import { prisma } from '../../config/db.js';
import {
  active,
  notCancelled,
  overlapping,
  startingIn,
} from '../../utils/queryHelpers.js';

// Database queries of the dashboard (FR-28). Only this layer talks to Prisma,
// and it only reads data (SDD 3.2). [from, to) is the period, in UTC instants.
export const dashboardRepository = {
  findOpeningHours() {
    return prisma.openingHours.findMany();
  },

  findPricingRules() {
    return prisma.pricingRule.findMany();
  },

  // The active courts, and an inactive court if it has a booking in the period.
  findCourts(from, to) {
    const bookings = { some: { ...notCancelled(), ...startingIn(from, to) } };
    return prisma.court.findMany({
      where: { OR: [active(), { bookings }] },
      orderBy: { id: 'asc' },
    });
  },

  // Every booking starting in the period, cancelled or not, also of the
  // players who deleted their account since.
  findBookings(from, to) {
    return prisma.booking.findMany({
      where: startingIn(from, to),
      select: {
        courtId: true,
        startTime: true,
        endTime: true,
        status: true,
        paymentStatus: true,
        courtPrice: true,
        feesTotal: true,
        equipment: { select: { quantity: true, unitPrice: true } },
      },
    });
  },

  findClosures(from, to) {
    return prisma.courtClosure.findMany({ where: overlapping(from, to) });
  },

  // Items handed out during the period.
  countRentals(from, to) {
    return prisma.rental.count({
      where: { pickedUpAt: { gte: from, lt: to } },
    });
  },

  // Items returned damaged or missing during the period.
  countIncidents(from, to) {
    return prisma.rental.count({
      where: {
        returnedAt: { gte: from, lt: to },
        returnCondition: { in: ['DAMAGED', 'MISSING'] },
      },
    });
  },
};
