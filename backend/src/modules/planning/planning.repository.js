import { prisma } from '../../config/db.js';
import {
  active,
  notCancelled,
  overlapping,
  startingIn,
} from '../../utils/queryHelpers.js';

// Database queries of the daily planning (FR-27). Only this layer talks to
// Prisma. [from, to) is the whole day, in UTC instants.
export const planningRepository = {
  findOpeningHours(dayOfWeek) {
    return prisma.openingHours.findUnique({ where: { dayOfWeek } });
  },

  // The active courts, and an inactive court if it still has a booking that day.
  findCourts(from, to) {
    return prisma.court.findMany({
      where: {
        OR: [
          active(),
          {
            bookings: { some: { ...notCancelled(), ...startingIn(from, to) } },
          },
        ],
      },
      orderBy: { id: 'asc' },
    });
  },

  // The bookings starting that day, with the player and the equipment. Every
  // status but cancelled: a cancelled booking frees its slot.
  findBookings(from, to) {
    return prisma.booking.findMany({
      where: { ...notCancelled(), ...startingIn(from, to) },
      include: {
        user: { select: { firstName: true, lastName: true, phone: true } },
        equipment: {
          include: { type: { select: { name: true } } },
          orderBy: { typeId: 'asc' },
        },
      },
      orderBy: { startTime: 'asc' },
    });
  },

  // The closures overlapping the day.
  findClosures(from, to) {
    return prisma.courtClosure.findMany({
      where: overlapping(from, to),
      orderBy: { startTime: 'asc' },
    });
  },
};
