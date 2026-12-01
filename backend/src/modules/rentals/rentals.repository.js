import { prisma } from '../../config/db.js';
import { WITH_EQUIPMENT } from '../bookings/bookingEquipment.repository.js';

// A booking with what the pick-up needs: court, equipment and its rentals.
const WITH_RENTALS = {
  ...WITH_EQUIPMENT,
  user: { select: { firstName: true, lastName: true } },
  rentals: {
    include: {
      item: {
        select: {
          code: true,
          typeId: true,
          type: { select: { name: true } },
        },
      },
    },
    orderBy: { id: 'asc' },
  },
};

// Database queries of the equipment pick-up (FR-20). Only this layer talks
// to Prisma.
export const rentalsRepository = {
  findBooking(id, db = prisma) {
    return db.booking.findUnique({ where: { id }, include: WITH_RENTALS });
  },

  // Every item of the given types, so the front desk sees which ones can be
  // handed out (AVAILABLE) and which cannot.
  findItemsOfTypes(typeIds) {
    return prisma.equipmentItem.findMany({
      where: { typeId: { in: typeIds } },
      select: { id: true, code: true, typeId: true, status: true },
      orderBy: { code: 'asc' },
    });
  },

  // Records the pick-up in one transaction (SDD 6.2). The booking row is
  // locked first, then the chosen items (always in id order): two desks that
  // hand out the same item, or for the same booking, run one after the other,
  // and the second one sees the first one's items as RENTED.
  // check(booking, items) gives the ids of the items to hand out, or throws.
  // Returns the booking with its new rentals, or null if it is not confirmed.
  pickUp(bookingId, codes, now, check) {
    return prisma.$transaction(async (tx) => {
      const [row] =
        await tx.$queryRaw`SELECT status FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
      if (row?.status !== 'CONFIRMED') return null;

      const found = await tx.equipmentItem.findMany({
        where: { code: { in: codes } },
        select: { id: true },
        orderBy: { id: 'asc' },
      });
      for (const { id } of found) {
        await tx.$queryRaw`SELECT id FROM equipment_items WHERE id = ${id} FOR UPDATE`;
      }
      const items = await tx.equipmentItem.findMany({
        where: { code: { in: codes } },
        include: { type: { select: { name: true } } },
      });
      const booking = await this.findBooking(bookingId, tx);
      const itemIds = check(booking, items);

      await tx.rental.createMany({
        data: itemIds.map((itemId) => ({ bookingId, itemId, pickedUpAt: now })),
      });
      await tx.equipmentItem.updateMany({
        where: { id: { in: itemIds } },
        data: { status: 'RENTED' },
      });
      return this.findBooking(bookingId, tx);
    });
  },

  // Records the return in one transaction (FR-21, FR-22). The booking row is
  // locked first: two desks returning the items of the same booking run one
  // after the other, and the second one sees them already returned.
  // check(rentals) gives { lines, feesTotal }, or throws. Each rental gets
  // its return time, condition and fee; each item its new status; the fees
  // are added to the booking. Returns false if the booking does not exist.
  returnItems(bookingId, now, check) {
    return prisma.$transaction(async (tx) => {
      const [row] =
        await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
      if (!row) return false;

      const rentals = await tx.rental.findMany({
        where: { bookingId },
        include: { item: { include: { type: true } } },
      });
      const { lines, feesTotal } = check(rentals);

      for (const line of lines) {
        await tx.rental.update({
          where: { id: line.rentalId },
          data: {
            returnedAt: now,
            returnCondition: line.condition,
            feeCharged: line.fee,
          },
        });
        await tx.equipmentItem.update({
          where: { id: line.itemId },
          data: { status: line.itemStatus },
        });
      }
      await tx.booking.update({
        where: { id: bookingId },
        data: { feesTotal: { increment: feesTotal } },
      });
      return true;
    });
  },
};
