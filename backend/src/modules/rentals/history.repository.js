import { prisma } from '../../config/db.js';

// What one line of the history shows: the item, and the booking with its
// court and its player. Most recent pick-up first.
const HISTORY = {
  include: {
    item: {
      select: { id: true, code: true, type: { select: { name: true } } },
    },
    booking: {
      select: {
        id: true,
        startTime: true,
        guestName: true,
        court: { select: { name: true } },
        user: { select: { id: true, firstName: true, lastName: true } },
      },
    },
  },
  orderBy: [{ pickedUpAt: 'desc' }, { id: 'desc' }],
};

// Database queries of the rental history (FR-23). Only this layer talks to
// Prisma.
export const historyRepository = {
  findItem(id) {
    return prisma.equipmentItem.findUnique({
      where: { id },
      include: { type: { select: { name: true } } },
    });
  },

  // Any account: a staff member can also have bookings.
  findPlayer(id) {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, firstName: true, lastName: true },
    });
  },

  findRentalsOfItem(itemId) {
    return prisma.rental.findMany({ where: { itemId }, ...HISTORY });
  },

  findRentalsOfPlayer(userId) {
    return prisma.rental.findMany({
      where: { booking: { userId } },
      ...HISTORY,
    });
  },
};
