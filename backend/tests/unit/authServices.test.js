import { beforeEach, describe, expect, it, vi } from 'vitest';
import { verificationRepository } from '../../src/modules/auth/verification.repository.js';
import { passwordResetRepository } from '../../src/modules/auth/passwordReset.repository.js';
import { notificationsService } from '../../src/modules/notifications/notifications.service.js';
import { usersRepository } from '../../src/modules/users/users.repository.js';
import { verificationService } from '../../src/modules/auth/verification.service.js';
import { passwordResetService } from '../../src/modules/auth/passwordReset.service.js';

// The services with fake repositories: no database. This is possible because
// the services no longer call Prisma themselves.
vi.mock('../../src/modules/auth/verification.repository.js', () => ({
  verificationRepository: {
    createToken: vi.fn(),
    findByTokenHash: vi.fn(),
    verifyAccount: vi.fn(),
  },
}));
vi.mock('../../src/modules/auth/passwordReset.repository.js', () => ({
  passwordResetRepository: {
    replaceToken: vi.fn(),
    findByTokenHash: vi.fn(),
    resetPassword: vi.fn(),
  },
}));
vi.mock('../../src/modules/notifications/notifications.service.js', () => ({
  notificationsService: { send: vi.fn() },
}));
vi.mock('../../src/modules/users/users.repository.js', () => ({
  usersRepository: { findByEmail: vi.fn() },
}));

const NOW = new Date('2026-12-01T10:00:00Z');
const LATER = new Date('2026-12-02T10:00:00Z');
const BEFORE = new Date('2026-11-30T10:00:00Z');

beforeEach(() => vi.clearAllMocks());

describe('verificationService.verify', () => {
  it('verifies the account of a valid link', async () => {
    verificationRepository.findByTokenHash.mockResolvedValue({
      id: 7,
      userId: 3,
      usedAt: null,
      expiresAt: LATER,
    });

    await verificationService.verify('abc', NOW);

    // Only the hash of the token is looked up, never the token itself.
    const [tokenHash] = verificationRepository.findByTokenHash.mock.calls[0];
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(verificationRepository.verifyAccount).toHaveBeenCalledWith(
      7,
      3,
      NOW,
    );
  });

  it('refuses an unknown, used or expired link', async () => {
    verificationRepository.findByTokenHash.mockResolvedValueOnce(null);
    await expect(verificationService.verify('abc', NOW)).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });

    verificationRepository.findByTokenHash.mockResolvedValueOnce({
      usedAt: BEFORE,
      expiresAt: LATER,
    });
    await expect(verificationService.verify('abc', NOW)).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });

    verificationRepository.findByTokenHash.mockResolvedValueOnce({
      usedAt: null,
      expiresAt: BEFORE,
    });
    await expect(verificationService.verify('abc', NOW)).rejects.toMatchObject({
      code: 'TOKEN_EXPIRED',
    });
    expect(verificationRepository.verifyAccount).not.toHaveBeenCalled();
  });

  it('sends a link valid 48 hours', async () => {
    const user = { id: 3, firstName: 'Ada', email: 'ada@example.com' };

    await verificationService.sendLink(user, NOW);

    const [userId, , expiresAt] =
      verificationRepository.createToken.mock.calls[0];
    expect(userId).toBe(3);
    expect(expiresAt).toEqual(new Date('2026-12-03T10:00:00Z'));
    expect(notificationsService.send).toHaveBeenCalledWith(
      expect.objectContaining({ user, type: 'EMAIL_VERIFICATION' }),
    );
  });
});

describe('passwordResetService', () => {
  const record = {
    id: 9,
    userId: 3,
    usedAt: null,
    expiresAt: LATER,
    user: { isActive: true, email: 'ada@example.com' },
  };

  it('refuses the link when the repository says it was used meanwhile', async () => {
    passwordResetRepository.findByTokenHash.mockResolvedValue(record);
    passwordResetRepository.resetPassword.mockResolvedValue(false);

    await expect(
      passwordResetService.reset('abc', 'NewPass123', NOW),
    ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('saves a bcrypt hash, never the password itself', async () => {
    passwordResetRepository.findByTokenHash.mockResolvedValue(record);
    passwordResetRepository.resetPassword.mockResolvedValue(true);

    await passwordResetService.reset('abc', 'NewPass123', NOW);

    const [args] = passwordResetRepository.resetPassword.mock.calls[0];
    expect(args).toMatchObject({
      tokenId: 9,
      userId: 3,
      email: 'ada@example.com',
      now: NOW,
    });
    expect(args.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('sends no link to an unknown email', async () => {
    usersRepository.findByEmail.mockResolvedValue(null);

    await passwordResetService.requestReset('nobody@example.com', NOW);

    expect(passwordResetRepository.replaceToken).not.toHaveBeenCalled();
    expect(notificationsService.send).not.toHaveBeenCalled();
  });
});
