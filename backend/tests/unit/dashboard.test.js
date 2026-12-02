import { describe, it, expect } from 'vitest';
import {
  buildDashboard,
  courtOccupancy,
  openPeriods,
  revenueOf,
} from '../../src/modules/dashboard/dashboard.js';
import { clubTime } from '../../src/utils/time.js';

// Reference data set (AC-11). Open 08:00-23:00 (900 minutes) every day; the
// weekday peak is 17:00-22:00 (300 minutes), the weekend is peak all day.
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const openingHours = DAYS.map((dayOfWeek) => ({
  dayOfWeek,
  openTime: '08:00',
  closeTime: '23:00',
}));
const rule = (dayOfWeek, startTime, endTime, label) => ({
  dayOfWeek,
  startTime,
  endTime,
  label,
});
const pricingRules = DAYS.flatMap((d) =>
  d === 0 || d === 6
    ? [rule(d, '08:00', '23:00', 'Peak')]
    : [
        rule(d, '08:00', '17:00', 'Off-peak'),
        rule(d, '17:00', '22:00', 'Peak'),
        rule(d, '22:00', '23:00', 'Off-peak'),
      ],
);
const WEDNESDAY = '2026-12-02';
const SATURDAY = '2026-12-05';

const period = (day, start, end) => ({
  start: clubTime(day, start),
  end: clubTime(day, end),
});
const booking = (courtId, day, start, end, extra = {}) => ({
  courtId,
  startTime: clubTime(day, start),
  endTime: clubTime(day, end),
  status: 'CONFIRMED',
  paymentStatus: 'UNPAID',
  courtPrice: '40.00',
  feesTotal: '0.00',
  equipment: [],
  ...extra,
});
const periodsOf = (from, to = from) =>
  openPeriods({ from, to, openingHours, pricingRules });

describe('dashboard occupancy (FR-28, AC-11)', () => {
  it('equals the value computed by hand: overall, peak and off-peak', () => {
    // 16:00-17:30: 60 minutes off-peak and 30 peak; 20:00-21:00: 60 peak.
    const occupancy = courtOccupancy(
      periodsOf(WEDNESDAY),
      [
        period(WEDNESDAY, '16:00', '17:30'),
        period(WEDNESDAY, '20:00', '21:00'),
      ],
      [],
    );

    expect(occupancy).toEqual({
      overall: { bookedMinutes: 150, openMinutes: 900, rate: 16.7 },
      peak: { bookedMinutes: 90, openMinutes: 300, rate: 30 },
      offPeak: { bookedMinutes: 60, openMinutes: 600, rate: 10 },
    });
  });

  it('counts the whole weekend as peak', () => {
    const occupancy = courtOccupancy(
      periodsOf(SATURDAY),
      [period(SATURDAY, '09:00', '10:30')],
      [],
    );

    expect(occupancy.peak).toEqual({
      bookedMinutes: 90,
      openMinutes: 900,
      rate: 10,
    });
    expect(occupancy.offPeak.rate).toBeNull();
  });

  it('takes the closures of the court out of the open time', () => {
    const occupancy = courtOccupancy(
      periodsOf(WEDNESDAY),
      [period(WEDNESDAY, '20:00', '21:30')],
      [period(WEDNESDAY, '08:00', '18:00')],
    );

    expect(occupancy.overall).toEqual({
      bookedMinutes: 90,
      openMinutes: 300,
      rate: 30,
    });
    expect(occupancy.peak.openMinutes).toBe(240);
    expect(occupancy.offPeak.openMinutes).toBe(60);
  });

  it('keeps the part of the day before and after a closure, and full days', () => {
    const occupancy = courtOccupancy(
      periodsOf(WEDNESDAY, '2026-12-03'),
      [],
      [period(WEDNESDAY, '10:00', '12:00')],
    );

    expect(occupancy.overall.openMinutes).toBe(1800 - 120);
  });

  it('ignores the days the club is closed', () => {
    const { open, peak } = openPeriods({
      from: WEDNESDAY,
      to: WEDNESDAY,
      openingHours: openingHours.filter((h) => h.dayOfWeek !== 3),
      pricingRules,
    });

    expect(open).toEqual([]);
    expect(peak).toEqual([]);
  });

  it('limits the peak hours to the opening hours', () => {
    const { peak } = openPeriods({
      from: WEDNESDAY,
      to: WEDNESDAY,
      openingHours: [{ dayOfWeek: 3, openTime: '18:00', closeTime: '20:00' }],
      pricingRules,
    });

    expect(peak).toEqual([period(WEDNESDAY, '18:00', '20:00')]);
  });
});

describe('dashboard of a period (FR-28)', () => {
  it('adds up the revenue: court, equipment and fees, and the part paid', () => {
    expect(
      revenueOf([
        booking(1, WEDNESDAY, '18:00', '19:00', {
          paymentStatus: 'PAID',
          feesTotal: '60.00',
          equipment: [{ quantity: 2, unitPrice: '4.00' }],
        }),
        booking(1, WEDNESDAY, '19:00', '20:00'),
      ]),
    ).toEqual({ total: '148.00', paid: '108.00' });
  });

  it('leaves the cancelled bookings out of the occupancy and the revenue', () => {
    const dashboard = buildDashboard({
      from: WEDNESDAY,
      to: WEDNESDAY,
      openingHours,
      pricingRules,
      courts: [
        { id: 1, name: 'Court 1' },
        { id: 2, name: 'Court 2' },
      ],
      bookings: [
        booking(1, WEDNESDAY, '18:00', '19:30'),
        booking(2, WEDNESDAY, '10:00', '11:30', { status: 'COMPLETED' }),
        booking(2, WEDNESDAY, '12:00', '13:30', { status: 'CANCELLED' }),
      ],
      closures: [
        {
          courtId: 1,
          startTime: clubTime(WEDNESDAY, '08:00'),
          endTime: clubTime(WEDNESDAY, '15:30'),
        },
      ],
      rentals: 5,
      incidents: 2,
    });

    // Court 1: 90 of 450 minutes (closed until 15:30); court 2: 90 of 900.
    expect(dashboard.courts.map((c) => c.occupancy.overall.rate)).toEqual([
      20, 10,
    ]);
    expect(dashboard).toMatchObject({
      bookings: 2,
      cancellations: 1,
      rentals: 5,
      incidents: 2,
      revenue: { total: '80.00', paid: '0.00' },
    });
  });
});
