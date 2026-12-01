import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/config/db.js';
import {
  active,
  confirmedOverlapping,
  notCancelled,
  overlapping,
  startingIn,
} from '../../src/utils/queryHelpers.js';
import { resetDb } from '../helpers/resetDb.js';

// The helpers on a real PostgreSQL: the rows they find are the ones the
// repositories expect. The slot looked at is 10:00-11:30.
const at = (time) => new Date(`2026-12-05T${time}:00Z`);
const FROM = at('10:00');
const TO = at('11:30');

describe('query helpers (integration)', () => {
  // Booking id by name, e.g. ids.inside.
  const ids = {};

  beforeAll(async () => {
    await resetDb();
    const user = await prisma.user.create({
      data: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        phone: '0612345678',
        passwordHash: 'x',
      },
    });
    // One court per booking: no_overlap would refuse two overlapping
    // confirmed bookings on the same court.
    const bookings = {
      inside: ['10:30', '11:00', 'CONFIRMED'],
      across: ['09:00', '10:30', 'CONFIRMED'],
      before: ['08:30', '10:00', 'CONFIRMED'], // ends when the slot starts
      after: ['11:30', '13:00', 'CONFIRMED'], // starts when the slot ends
      cancelled: ['10:00', '11:30', 'CANCELLED'],
      completed: ['10:00', '11:00', 'COMPLETED'],
    };
    for (const [name, [start, end, status]] of Object.entries(bookings)) {
      const court = await prisma.court.create({
        data: { name: `Court ${name}`, isActive: name !== 'after' },
      });
      const booking = await prisma.booking.create({
        data: {
          userId: user.id,
          createdById: user.id,
          courtId: court.id,
          startTime: at(start),
          endTime: at(end),
          status,
          courtPrice: 40,
        },
      });
      ids[name] = booking.id;
    }
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  const bookingNames = async (where) => {
    const found = await prisma.booking.findMany({ where });
    const byId = Object.fromEntries(
      Object.entries(ids).map(([name, id]) => [id, name]),
    );
    return found.map((b) => byId[b.id]).sort();
  };

  it('overlapping finds every booking crossing the slot, whatever its status', async () => {
    expect(await bookingNames(overlapping(FROM, TO))).toEqual([
      'across',
      'cancelled',
      'completed',
      'inside',
    ]);
  });

  it('confirmedOverlapping leaves out the cancelled and the touching bookings', async () => {
    expect(await bookingNames(confirmedOverlapping(FROM, TO))).toEqual([
      'across',
      'inside',
    ]);
  });

  it('confirmedOverlapping can leave the booking being changed out', async () => {
    expect(
      await bookingNames(
        confirmedOverlapping(FROM, TO, { exceptId: ids.inside }),
      ),
    ).toEqual(['across']);
  });

  it('startingIn and notCancelled give the bookings of a period', async () => {
    expect(
      await bookingNames({ ...notCancelled(), ...startingIn(FROM, TO) }),
    ).toEqual(['completed', 'inside']);
  });

  it('active leaves the inactive courts out', async () => {
    const courts = await prisma.court.findMany({ where: active() });
    expect(courts.map((c) => c.name)).not.toContain('Court after');
    expect(courts).toHaveLength(5);
  });

  it('agrees with the no_overlap constraint of the database', async () => {
    // A confirmed booking that only touches "inside" (11:00-11:30 on its
    // court) is accepted by PostgreSQL, and the helper does not see an
    // overlap either.
    const { courtId, userId } = await prisma.booking.findUnique({
      where: { id: ids.inside },
    });
    const touching = { courtId, ...confirmedOverlapping(at('11:00'), TO) };
    expect(await prisma.booking.count({ where: touching })).toBe(0);
    await expect(
      prisma.booking.create({
        data: {
          userId,
          createdById: userId,
          courtId,
          startTime: at('11:00'),
          endTime: TO,
          courtPrice: 20,
        },
      }),
    ).resolves.toBeDefined();
  });
});
