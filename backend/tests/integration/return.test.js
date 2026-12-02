import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { clearBookings, resetDb } from '../helpers/resetDb.js';
import { addDays, clubTime, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const day = addDays(clubToday(), 1);

// FR-21, FR-22, UC-11, AC-10: the front desk records the return and the
// condition of each item; damage and losses are charged to the booking of
// the player.
describe('equipment return', () => {
  let ada;
  let court;
  let staff;
  let items;

  // A booking of Ada whose items are handed out: one rental per code, each
  // item RENTED.
  const bookingWithRentals = async (codes, start = '18:00', end = '19:30') => {
    const booking = await prisma.booking.create({
      data: {
        courtId: court.id,
        userId: ada.id,
        createdById: ada.id,
        startTime: clubTime(day, start),
        endTime: clubTime(day, end),
        courtPrice: 60,
      },
    });
    for (const code of codes) {
      await prisma.rental.create({
        data: { bookingId: booking.id, itemId: items[code].id },
      });
      await prisma.equipmentItem.update({
        where: { code },
        data: { status: 'RENTED' },
      });
    }
    const rentals = await prisma.rental.findMany({
      where: { bookingId: booking.id },
      include: { item: true },
    });
    // { 'RKT-01': rentalId, ... }
    const rentalOf = Object.fromEntries(
      rentals.map((r) => [r.item.code, r.id]),
    );
    return { booking, rentalOf };
  };

  const giveBack = (bookingId, returns) =>
    staff
      .post(`/api/staff/bookings/${bookingId}/return`)
      .send({ items: returns });

  const statusOf = async (code) =>
    (await prisma.equipmentItem.findUnique({ where: { code } })).status;

  beforeAll(async () => {
    await resetDb();
    court = await prisma.court.create({ data: { name: 'Court 1' } });
    const racket = await prisma.equipmentType.create({
      data: {
        name: 'Racket',
        category: 'RACKET',
        rentalPrice: 4,
        damageFee: 60,
      },
    });
    const balls = await prisma.equipmentType.create({
      data: { name: 'Balls', category: 'BALLS', rentalPrice: 5, damageFee: 5 },
    });
    items = {};
    for (const [typeId, code] of [
      [racket.id, 'RKT-01'],
      [racket.id, 'RKT-02'],
      [balls.id, 'BAL-01'],
    ]) {
      items[code] = await prisma.equipmentItem.create({
        data: { typeId, code },
      });
    }
    const passwordHash = await bcrypt.hash(PASSWORD, 4);
    const user = (firstName, role) =>
      prisma.user.create({
        data: {
          firstName,
          lastName: 'Test',
          email: `${firstName.toLowerCase()}@example.com`,
          phone: '0612345678',
          passwordHash,
          role,
          isVerified: true,
        },
      });
    ada = await user('Ada', 'PLAYER');
    await user('Sam', 'STAFF');
    staff = request.agent(app);
    await staff
      .post('/api/auth/login')
      .send({ email: 'sam@example.com', password: PASSWORD });
  });

  afterEach(async () => {
    await clearBookings();
    await prisma.equipmentItem.updateMany({ data: { status: 'AVAILABLE' } });
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('sets OK items AVAILABLE, damaged DAMAGED, missing LOST, and adds the damage fees to the booking (AC-10)', async () => {
    const { booking, rentalOf } = await bookingWithRentals([
      'RKT-01',
      'RKT-02',
      'BAL-01',
    ]);

    const res = await giveBack(booking.id, [
      { rentalId: rentalOf['RKT-01'], condition: 'OK' },
      { rentalId: rentalOf['RKT-02'], condition: 'DAMAGED' },
      { rentalId: rentalOf['BAL-01'], condition: 'MISSING' },
    ]);

    expect(res.status).toBe(200);
    expect(await statusOf('RKT-01')).toBe('AVAILABLE');
    expect(await statusOf('RKT-02')).toBe('DAMAGED');
    expect(await statusOf('BAL-01')).toBe('LOST');
    // Court 60.00 + damage fees 60.00 (racket) + 5.00 (balls).
    expect(res.body).toMatchObject({
      feesTotal: '65.00',
      totalPrice: '125.00',
    });
    expect(
      res.body.rentals.map(({ code, returnCondition }) => [
        code,
        returnCondition,
      ]),
    ).toEqual([
      ['RKT-01', 'OK'],
      ['RKT-02', 'DAMAGED'],
      ['BAL-01', 'MISSING'],
    ]);
    expect(res.body.rentals.every((r) => r.returnedAt)).toBe(true);

    // Each incident is recorded with its fee, on the booking of the player.
    const incidents = await prisma.rental.findMany({
      where: { returnCondition: { in: ['DAMAGED', 'MISSING'] } },
      include: { booking: { select: { userId: true } } },
      orderBy: { id: 'asc' },
    });
    expect(
      incidents.map((r) => [Number(r.feeCharged), r.booking.userId]),
    ).toEqual([
      [60, ada.id],
      [5, ada.id],
    ]);
  });

  it('adds the fees of a second return to those of the first one', async () => {
    const { booking, rentalOf } = await bookingWithRentals([
      'RKT-01',
      'RKT-02',
    ]);

    await giveBack(booking.id, [
      { rentalId: rentalOf['RKT-01'], condition: 'DAMAGED' },
    ]);
    const res = await giveBack(booking.id, [
      { rentalId: rentalOf['RKT-02'], condition: 'MISSING' },
    ]);

    expect(res.body.feesTotal).toBe('120.00');
  });

  it('refuses an item already returned, an item of another booking, an unknown booking and a wrong condition', async () => {
    const { booking, rentalOf } = await bookingWithRentals(['RKT-01']);
    const other = await bookingWithRentals(['RKT-02'], '10:00', '11:00');
    await giveBack(booking.id, [
      { rentalId: rentalOf['RKT-01'], condition: 'DAMAGED' },
    ]);

    const again = await giveBack(booking.id, [
      { rentalId: rentalOf['RKT-01'], condition: 'OK' },
    ]);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_RETURNED');
    expect(await statusOf('RKT-01')).toBe('DAMAGED'); // nothing changed

    const notHers = await giveBack(booking.id, [
      { rentalId: other.rentalOf['RKT-02'], condition: 'OK' },
    ]);
    expect(notHers.status).toBe(404);
    expect(notHers.body.error.code).toBe('RENTAL_NOT_FOUND');
    expect(await statusOf('RKT-02')).toBe('RENTED');

    const unknown = await giveBack(999999, [{ rentalId: 1, condition: 'OK' }]);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('BOOKING_NOT_FOUND');

    const wrong = await giveBack(booking.id, [
      { rentalId: rentalOf['RKT-01'], condition: 'BROKEN' },
    ]);
    expect(wrong.status).toBe(400);

    const fees = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(Number(fees.feesTotal)).toBe(60); // charged once
  });

  it('charges a damaged item once when two desks return it at the same time', async () => {
    const { booking, rentalOf } = await bookingWithRentals(['RKT-01']);
    const returns = [{ rentalId: rentalOf['RKT-01'], condition: 'DAMAGED' }];

    const answers = await Promise.all([
      giveBack(booking.id, returns),
      giveBack(booking.id, returns),
    ]);

    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    const saved = await prisma.booking.findUnique({
      where: { id: booking.id },
    });
    expect(Number(saved.feesTotal)).toBe(60);
  });
});
