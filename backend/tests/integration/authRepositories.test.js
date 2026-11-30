import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/config/db.js';
import { passwordResetRepository } from '../../src/modules/auth/passwordReset.repository.js';
import { verificationRepository } from '../../src/modules/auth/verification.repository.js';
import { notificationsRepository } from '../../src/modules/notifications/notifications.repository.js';
import { resetDb } from '../helpers/resetDb.js';

const NOW = new Date('2026-12-01T10:00:00Z');
const LATER = new Date('2026-12-01T11:00:00Z');

const createUser = () =>
  prisma.user.create({
    data: {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '0612345678',
      passwordHash: 'old-hash',
    },
  });

const findUser = (id) => prisma.user.findUnique({ where: { id } });

// The repositories created by moving Prisma out of the services, on a real
// PostgreSQL.
describe('auth and notifications repositories (integration)', () => {
  let user;

  beforeEach(async () => {
    await resetDb();
    user = await createUser();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('verifies the account and uses the link in one go', async () => {
    const token = await verificationRepository.createToken(
      user.id,
      'h1',
      LATER,
    );
    expect(await verificationRepository.findByTokenHash('h1')).toMatchObject({
      id: token.id,
      usedAt: null,
    });

    await verificationRepository.verifyAccount(token.id, user.id, NOW);

    expect((await findUser(user.id)).isVerified).toBe(true);
    const used = await verificationRepository.findByTokenHash('h1');
    expect(used.usedAt).toEqual(NOW);
  });

  it('keeps only the newest reset link usable', async () => {
    await passwordResetRepository.replaceToken(user.id, 'old', LATER, NOW);
    await passwordResetRepository.replaceToken(user.id, 'new', LATER, NOW);

    const old = await passwordResetRepository.findByTokenHash('old');
    expect(old.usedAt).toEqual(NOW);
    const newest = await passwordResetRepository.findByTokenHash('new');
    expect(newest.usedAt).toBeNull();
    expect(newest.user.email).toBe('ada@example.com');
  });

  it('resets the password once, ends the sessions and lifts the lock', async () => {
    await passwordResetRepository.replaceToken(user.id, 'h', LATER, NOW);
    const { id: tokenId } = await passwordResetRepository.findByTokenHash('h');
    await prisma.loginAttempt.create({
      data: { email: 'ada@example.com', failedCount: 5 },
    });
    const reset = () =>
      passwordResetRepository.resetPassword({
        tokenId,
        userId: user.id,
        email: 'ada@example.com',
        passwordHash: 'new-hash',
        now: NOW,
      });

    expect(await reset()).toBe(true);
    expect(await reset()).toBe(false);

    expect(await findUser(user.id)).toMatchObject({
      passwordHash: 'new-hash',
      sessionVersion: 1,
    });
    expect(await prisma.loginAttempt.count()).toBe(0);
  });

  it('records a notification', async () => {
    await notificationsRepository.create({
      userId: user.id,
      type: 'EMAIL_VERIFICATION',
      status: 'FAILED',
      error: 'SMTP down',
    });

    expect(await prisma.notification.findMany()).toEqual([
      expect.objectContaining({ status: 'FAILED', error: 'SMTP down' }),
    ]);
  });
});
