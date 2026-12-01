import { prisma } from '../../config/db.js';
import { WITH_EQUIPMENT } from '../bookings/bookingEquipment.repository.js';

// Database queries on the users table. Only this layer talks to Prisma.
export const usersRepository = {
  findByEmail(email) {
    return prisma.user.findUnique({ where: { email } });
  },

  findById(id) {
    return prisma.user.findUnique({ where: { id } });
  },

  create(data) {
    return prisma.user.create({ data });
  },

  // Fields left undefined are not changed.
  update(id, data) {
    return prisma.user.update({ where: { id }, data });
  },

  // The bookings of a user, with their court and equipment (export, FR-05).
  findBookings(userId) {
    return prisma.booking.findMany({
      where: { userId },
      include: WITH_EQUIPMENT,
      orderBy: { startTime: 'asc' },
    });
  },

  // Deletes an account by anonymisation (FR-05, NFR-10, SDD 4.2), in one
  // transaction. The user row stays, so the bookings keep their user_id and
  // still count in the statistics, but its name, email and phone are
  // replaced and its password hash removed; it cannot log in any more, and
  // the new session version ends every open session. The links sent by
  // email and the failed logins of the old email are deleted. Upcoming
  // bookings are cancelled, so their courts are free again.
  anonymise(user, now) {
    return prisma.$transaction(async (tx) => {
      await tx.booking.updateMany({
        where: { userId: user.id, status: 'CONFIRMED', startTime: { gt: now } },
        data: { status: 'CANCELLED' },
      });
      await tx.emailVerificationToken.deleteMany({
        where: { userId: user.id },
      });
      await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await tx.loginAttempt.deleteMany({ where: { email: user.email } });
      await tx.user.update({
        where: { id: user.id },
        data: {
          firstName: 'Deleted',
          lastName: 'account',
          email: `deleted-${user.id}@anonymised.invalid`,
          phone: '',
          passwordHash: '',
          isActive: false,
          isVerified: false,
          consentAt: null,
          sessionVersion: { increment: 1 },
        },
      });
    });
  },
};
