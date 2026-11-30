import { prisma } from '../../config/db.js';

// Database queries of the forgotten password (table password_reset_tokens).
// Only this layer talks to Prisma.
export const passwordResetRepository = {
  // Saves a new link; in the same transaction, the links of the user not used
  // yet are marked as used, so only the newest one works.
  replaceToken(userId, tokenHash, expiresAt, now) {
    return prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: now },
      }),
      prisma.passwordResetToken.create({
        data: { userId, tokenHash, expiresAt },
      }),
    ]);
  },

  // The link with its user (to check that the account is still active).
  findByTokenHash(tokenHash) {
    return prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
  },

  // In one transaction: the link is used (only if it was not used yet, so two
  // requests at the same time cannot both use it), the new password is saved,
  // the session version is increased (every open session ends) and a login
  // lock of the email is lifted. Returns false if the link was already used.
  resetPassword({ tokenId, userId, email, passwordHash, now }) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: tokenId, usedAt: null },
        data: { usedAt: now },
      });
      if (count === 0) return false;
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      await tx.loginAttempt.deleteMany({ where: { email } });
      return true;
    });
  },
};
