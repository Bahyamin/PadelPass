// Query helpers (Lab 7): the Prisma equivalent of the query helpers of a
// Mongoose schema. Mongoose chains them (Booking.find().confirmed()); Prisma
// has no chained queries, so each helper returns a piece of `where` that the
// repositories combine with the spread operator:
//   prisma.booking.findMany({ where: { courtId, ...confirmedOverlapping(from, to) } })
// One definition per rule: the overlap rule or the meaning of "active" is
// written once, here, instead of in every repository.
// Each call returns a new object, so a repository can change its copy safely.

// Rows still in use (courts, equipment types, users): an inactive row is kept
// for the history but no longer offered.
export const active = () => ({ isActive: true });

// Bookings that hold their slot and their equipment (RULE-05).
export const confirmed = () => ({ status: 'CONFIRMED' });

// Bookings shown in a planning: every status but cancelled.
export const notCancelled = () => ({ status: { not: 'CANCELLED' } });

// Rows of a period (booking, closure) that overlap [from, to): they start
// before `to` and end after `from`. Two periods that only touch (one ends at
// 10:00, the other starts at 10:00) do not overlap, like in the no_overlap
// constraint of the database.
export const overlapping = (from, to) => ({
  startTime: { lt: to },
  endTime: { gt: from },
});

// Rows that start in [from, to), e.g. the bookings of a day.
export const startingIn = (from, to) => ({
  startTime: { gte: from, lt: to },
});

// Confirmed bookings overlapping [from, to). exceptId: a booking left out (the
// one being moved or changed, which does not block itself).
export const confirmedOverlapping = (from, to, { exceptId } = {}) => ({
  ...confirmed(),
  ...overlapping(from, to),
  ...(exceptId && { id: { not: exceptId } }),
});
