import { prisma } from '../../config/db.js';
import { WITH_EQUIPMENT } from './bookingEquipment.repository.js';

// Database queries of the payment of a booking (FR-29). Only this layer
// talks to Prisma.
export const paymentRepository = {
  // Marks a booking as paid in one transaction. The booking row is locked
  // first (SELECT ... FOR UPDATE), so two desks marking it at the same time
  // run one after the other and the second one sees it PAID.
  // check(booking) gives the amount due, or throws. The audit line records
  // who marked it and when, with the amount (FR-29).
  // Returns null when the booking does not exist.
  markAsPaid(bookingId, userId, check) {
    return prisma.$transaction(async (tx) => {
      const [row] =
        await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
      if (!row) return null;

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: WITH_EQUIPMENT,
      });
      const amount = check(booking);

      await tx.booking.update({
        where: { id: bookingId },
        data: { paymentStatus: 'PAID' },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: 'PAY',
          entity: 'bookings',
          entityId: bookingId,
          details: { amount },
        },
      });
      return booking;
    });
  },
};
