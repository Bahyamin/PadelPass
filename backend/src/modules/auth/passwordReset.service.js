import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../../config/db.js';
import { config } from '../../config/index.js';
import { ValidationError } from '../../utils/errors.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { usersRepository } from '../users/users.repository.js';

// bcrypt cost from the SDD, section 8 (the same as the registration).
const BCRYPT_COST = 12;

// Only the hash goes to the database; the raw token only exists in the email.
const hash = (token) => createHash('sha256').update(token).digest('hex');

// The first name comes from the user: escape it before putting it in HTML.
const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const invalidLink = () =>
  new ValidationError('This reset link is not valid', 'INVALID_TOKEN');

// Forgotten password (FR-04, UC-02): a single-use link valid 1 hour.
export const passwordResetService = {
  // Emails a reset link if the email belongs to an active account. The
  // caller always gives the same answer, so nobody learns which emails have
  // an account. A new link replaces the links not used yet.
  async requestReset(email, now = new Date()) {
    const user = await usersRepository.findByEmail(email);
    if (!user || !user.isActive) return;

    const token = randomBytes(32).toString('hex');
    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hash(token),
          expiresAt: new Date(now.getTime() + config.resetLinkMinutes * 60000),
        },
      }),
    ]);

    const link = `${config.appUrl}/reset-password?token=${token}`;
    const minutes = config.resetLinkMinutes;
    await notificationsService.send({
      user,
      type: 'PASSWORD_RESET',
      subject: 'Reset your PadelBook password',
      text:
        `Hello ${user.firstName},\n\n` +
        `To choose a new password, open this link:\n${link}\n\n` +
        `The link is valid for ${minutes} minutes and can be used once. ` +
        'If you did not ask for it, ignore this email: your password stays the same.',
      html:
        `<p>Hello ${escapeHtml(user.firstName)},</p>` +
        `<p><a href="${link}">Choose a new password</a></p>` +
        `<p>The link is valid for ${minutes} minutes and can be used once. ` +
        'If you did not ask for it, ignore this email: your password stays the same.</p>',
    });
  },

  // Sets the new password of a valid, unused and unexpired link. In the same
  // transaction: the link is used (only once, even for two requests at the
  // same time), the session version is increased (every open session ends),
  // and a login lock of the email is lifted.
  async reset(token, password, now = new Date()) {
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hash(token) },
      include: { user: true },
    });
    if (!record || record.usedAt || !record.user.isActive) {
      throw invalidLink();
    }
    if (record.expiresAt < now) {
      throw new ValidationError(
        'This reset link has expired, ask for a new one',
        'TOKEN_EXPIRED',
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      if (count === 0) throw invalidLink();
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      await tx.loginAttempt.deleteMany({ where: { email: record.user.email } });
    });
  },
};
