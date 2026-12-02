import { addDays, clubTime, dayOfWeek } from '../../utils/time.js';
import { formatPrice } from '../bookings/pricing.js';

const MINUTE = 60 * 1000;

const toCents = (price) => Math.round(Number(price) * 100);

// RULE-07: a slot is peak when its pricing rule is labelled "Peak" (whatever
// the case); every other open slot is off-peak.
const isPeak = (rule) => rule.label.trim().toLowerCase() === 'peak';

// Periods are { start, end } instants. Minutes shared by two periods.
function sharedMinutes(a, b) {
  const start = Math.max(a.start.getTime(), b.start.getTime());
  const end = Math.min(a.end.getTime(), b.end.getTime());
  return Math.max(0, end - start) / MINUTE;
}

// The periods without the parts covered by the holes.
function subtract(periods, holes) {
  return holes.reduce(
    (left, hole) =>
      left.flatMap((p) =>
        hole.end <= p.start || hole.start >= p.end
          ? [p]
          : [
              { start: p.start, end: hole.start },
              { start: hole.end, end: p.end },
            ].filter((part) => part.start < part.end),
      ),
    periods,
  );
}

// The open periods of the club from day `from` to day `to` (both included),
// and their peak part, as instants: { open, peak }.
export function openPeriods({ from, to, openingHours, pricingRules }) {
  const open = [];
  const peak = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const weekDay = dayOfWeek(day);
    const hours = openingHours.find((h) => h.dayOfWeek === weekDay);
    if (!hours) continue;
    open.push({
      start: clubTime(day, hours.openTime),
      end: clubTime(day, hours.closeTime),
    });
    for (const rule of pricingRules) {
      if (rule.dayOfWeek !== weekDay || !isPeak(rule)) continue;
      const start =
        rule.startTime > hours.openTime ? rule.startTime : hours.openTime;
      const end =
        rule.endTime < hours.closeTime ? rule.endTime : hours.closeTime;
      if (start < end) {
        peak.push({ start: clubTime(day, start), end: clubTime(day, end) });
      }
    }
  }
  return { open, peak };
}

const totalMinutes = (periods) =>
  periods.reduce((sum, p) => sum + (p.end - p.start) / MINUTE, 0);

const bookedMinutesIn = (periods, bookings) =>
  bookings.reduce(
    (sum, b) => sum + periods.reduce((s, p) => s + sharedMinutes(b, p), 0),
    0,
  );

// Occupancy rate = booked minutes / open minutes, in %, with one decimal;
// null when there is no open minute.
const rate = (bookedMinutes, openMinutes) => ({
  bookedMinutes,
  openMinutes,
  rate:
    openMinutes > 0
      ? Math.round((bookedMinutes / openMinutes) * 1000) / 10
      : null,
});

// Occupancy of one court (FR-28, AC-11): overall, peak and off-peak. The
// closures of the court are not open time.
export function courtOccupancy({ open, peak }, bookings, closures) {
  const openLeft = subtract(open, closures);
  const peakLeft = subtract(peak, closures);
  const booked = bookedMinutesIn(openLeft, bookings);
  const bookedPeak = bookedMinutesIn(peakLeft, bookings);
  const total = totalMinutes(openLeft);
  const totalPeak = totalMinutes(peakLeft);
  return {
    overall: rate(booked, total),
    peak: rate(bookedPeak, totalPeak),
    offPeak: rate(booked - bookedPeak, total - totalPeak),
  };
}

// Revenue of the bookings: court, equipment and damage fees (RULE-09), and
// the part already paid (FR-29).
export function revenueOf(bookings) {
  let total = 0;
  let paid = 0;
  for (const booking of bookings) {
    const equipment = booking.equipment.reduce(
      (sum, e) => sum + e.quantity * toCents(e.unitPrice),
      0,
    );
    const amount =
      toCents(booking.courtPrice) + equipment + toCents(booking.feesTotal);
    total += amount;
    if (booking.paymentStatus === 'PAID') paid += amount;
  }
  return { total: formatPrice(total), paid: formatPrice(paid) };
}

const toPeriod = ({ startTime, endTime }) => ({
  start: startTime,
  end: endTime,
});

// The dashboard of a period (FR-28). Pure function: it only uses its
// arguments, so it is easy to unit test (AC-11).
// - bookings: every booking starting in the period, with its equipment
// - closures: the closures overlapping the period
// - rentals: number of items handed out; incidents: damaged or missing items
export function buildDashboard({
  from,
  to,
  openingHours,
  pricingRules,
  courts,
  bookings,
  closures,
  rentals,
  incidents,
}) {
  const kept = bookings.filter((b) => b.status !== 'CANCELLED');
  const periods = openPeriods({ from, to, openingHours, pricingRules });
  return {
    from,
    to,
    courts: courts.map((court) => ({
      id: court.id,
      name: court.name,
      occupancy: courtOccupancy(
        periods,
        kept.filter((b) => b.courtId === court.id).map(toPeriod),
        closures.filter((c) => c.courtId === court.id).map(toPeriod),
      ),
    })),
    bookings: kept.length,
    cancellations: bookings.length - kept.length,
    rentals,
    incidents,
    revenue: revenueOf(kept),
  };
}
