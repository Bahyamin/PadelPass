import { prisma } from '../../config/db.js';

// Database queries of the email verification (table email_verification_tokens).
// Only this layer talks to Prisma.
export const verificationRepository = {
  createToken(userId, tokenHash, expiresAt) {
    return prisma.emailVerificationToken.create({
      data: { userId, tokenHash, expiresAt },
    });
  },

  findByTokenHash(tokenHash) {
    return prisma.emailVerificationToken.findUnique({ where: { tokenHash } });
  },

  // Both changes or none: the account is verified and the link used once.
  verifyAccount(tokenId, userId, now) {
    return prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { isVerified: true },
      }),
      prisma.emailVerificationToken.update({
        where: { id: tokenId },
        data: { usedAt: now },
      }),
    ]);
  },
};
