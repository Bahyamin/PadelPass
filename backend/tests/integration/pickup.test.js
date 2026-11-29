import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { clearBookings, resetDb } from '../helpers/resetDb.js';
import { addDays, clubTime, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const day = addDays(clubToday(), 1);

// FR-20, BR-10, UC-10: the front desk records which items it hands out for
// a booking; each item becomes RENTED with the time of the pick-up.
describe('equipment pick-up', () => {
  let ada;
  let court;
  let racket;
  let balls;
  let staff;

  const createUser = async (firstName, role = 'PLAYER') =>
    prisma.user.create({
      data: {
        firstName,
        lastName: 'Test',
        email: `${firstName.toLowerCase()}@example.com`,
        phone: '0612345678',
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        role,
        isVerified: true,
      },
    });

  // A booking of Ada at 18:00 with 2 rackets and 1 tube of balls.
  const reservedBooking = (extra = {}) =>
    prisma.booking.create({
      data: {
        courtId: court.id,
        userId: ada.id,
        createdById: ada.id,
        startTime: clubTime(day, '18:00'),
        endTime: clubTime(day, '19:30'),
        courtPrice: 60,
        equipment: {
          create: [
            { typeId: racket.id, quantity: 2, unitPrice: 4 },
            { typeId: balls.id, quantity: 1, unitPrice: 5 },
          ],
        },
        ...extra,
      },
    });

  const pickUp = (bookingId, codes) =>
    staff.post(`/api/staff/bookings/${bookingId}/pickup`).send({ codes });

  const statusOf = async (code) =>
    (await prisma.equipmentItem.findUnique({ where: { code } })).status;

  beforeAll(async () => {
    await resetDb();
    court = await prisma.court.create({ data: { name: 'Court 1' } });
    racket = await prisma.equipmentType.create({
      data: {
        name: 'Racket',
        category: 'RACKET',
        rentalPrice: 4,
        damageFee: 60,
      },
    });
    balls = await prisma.equipmentType.create({
      data: { name: 'Balls', category: 'BALLS', rentalPrice: 5, damageFee: 5 },
    });
    const shoes = await prisma.equipmentType.create({
      data: { name: 'Shoes', category: 'SHOES', rentalPrice: 3, damageFee: 40 },
    });
    await prisma.equipmentItem.createMany({
      data: [
        { typeId: racket.id, code: 'RKT-01' },
        { typeId: racket.id, code: 'RKT-02' },
        { typeId: racket.id, code: 'RKT-03' },
        { typeId: racket.id, code: 'RKT-04', status: 'DAMAGED' },
        { typeId: balls.id, code: 'BAL-01' },
        { typeId: shoes.id, code: 'SHO-01' },
      ],
    });
    ada = await createUser('Ada');
    await createUser('Sam', 'STAFF');
    staff = request.agent(app);
    await staff
      .post('/api/auth/login')
      .send({ email: 'sam@example.com', password: PASSWORD });
  });

  afterEach(async () => {
    await clearBookings();
    await prisma.equipmentItem.updateMany({
      where: { code: { not: 'RKT-04' } },
      data: { status: 'AVAILABLE' },
    });
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('lists each reserved type with its items and their status', async () => {
    const booking = await reservedBooking();

    const res = await staff.get(`/api/staff/bookings/${booking.id}/pickup`);

    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({
      id: booking.id,
      courtName: 'Court 1',
      start: '18:00',
      player: 'Ada Test',
    });
    expect(res.body.types).toEqual([
      {
        typeId: racket.id,
        name: 'Racket',
        reserved: 2,
        handedOut: 0,
        remaining: 2,
        items: [
          { id: expect.any(Number), code: 'RKT-01', status: 'AVAILABLE' },
          { id: expect.any(Number), code: 'RKT-02', status: 'AVAILABLE' },
          { id: expect.any(Number), code: 'RKT-03', status: 'AVAILABLE' },
          { id: expect.any(Number), code: 'RKT-04', status: 'DAMAGED' },
        ],
      },
      expect.objectContaining({ name: 'Balls', reserved: 1, remaining: 1 }),
    ]);
    expect(res.body.handedOut).toEqual([]);
  });

  it('records the items handed out: they become RENTED with the pick-up time', async () => {
    const booking = await reservedBooking();
    const before = new Date();

    const res = await pickUp(booking.id, ['rkt-01', 'BAL-01']);

    expect(res.status).toBe(201);
    expect(res.body.handedOut.map((r) => r.code)).toEqual(['RKT-01', 'BAL-01']);
    expect(res.body.types[0]).toMatchObject({ handedOut: 1, remaining: 1 });
    expect(await statusOf('RKT-01')).toBe('RENTED');
    expect(await statusOf('BAL-01')).toBe('RENTED');
    const rentals = await prisma.rental.findMany({
      where: { bookingId: booking.id },
    });
    expect(rentals).toHaveLength(2);
    expect(rentals[0].pickedUpAt.getTime()).toBeGreaterThanOrEqual(
      before.getTime() - 1000,
    );

    // The details of the booking show them (PAD-36).
    const details = await staff.get(`/api/bookings/${booking.id}`);
    expect(details.body.rentals.map((r) => r.code)).toEqual([
      'RKT-01',
      'BAL-01',
    ]);
  });

  it('refuses an item that is not AVAILABLE, and saves nothing', async () => {
    const booking = await reservedBooking();
    await prisma.equipmentItem.update({
      where: { code: 'RKT-02' },
      data: { status: 'RENTED' },
    });

    for (const code of ['RKT-02', 'RKT-04']) {
      const res = await pickUp(booking.id, ['RKT-01', code]);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ITEM_NOT_AVAILABLE');
    }
    expect(await statusOf('RKT-01')).toBe('AVAILABLE');
    expect(await prisma.rental.count()).toBe(0);
  });

  it('refuses more items than reserved, a type not reserved and an unknown code', async () => {
    const booking = await reservedBooking();

    const tooMany = await pickUp(booking.id, ['RKT-01', 'RKT-02', 'RKT-03']);
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error.code).toBe('TOO_MANY_ITEMS');

    const notReserved = await pickUp(booking.id, ['SHO-01']);
    expect(notReserved.status).toBe(409);
    expect(notReserved.body.error.code).toBe('ITEM_NOT_RESERVED');

    const unknown = await pickUp(booking.id, ['XYZ-99']);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('ITEM_NOT_FOUND');

    const empty = await pickUp(booking.id, []);
    expect(empty.status).toBe(400);
  });

  it('counts the items already handed out for the booking', async () => {
    const booking = await reservedBooking();
    expect((await pickUp(booking.id, ['RKT-01'])).status).toBe(201);

    const second = await pickUp(booking.id, ['RKT-02']);
    expect(second.status).toBe(201);
    expect(second.body.types[0]).toMatchObject({ handedOut: 2, remaining: 0 });

    const third = await pickUp(booking.id, ['RKT-03']);
    expect(third.status).toBe(409);
    expect(third.body.error.code).toBe('TOO_MANY_ITEMS');
  });

  it('gives an item to only one of two bookings handing it out at the same time', async () => {
    const first = await reservedBooking();
    const second = await reservedBooking({
      startTime: clubTime(day, '20:00'),
      endTime: clubTime(day, '21:30'),
    });

    const results = await Promise.all([
      pickUp(first.id, ['RKT-01']),
      pickUp(second.id, ['RKT-01']),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.rental.count()).toBe(1);
  });

  it('refuses a cancelled booking and an unknown one', async () => {
    const cancelled = await reservedBooking({ status: 'CANCELLED' });

    const res = await pickUp(cancelled.id, ['RKT-01']);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BOOKING_NOT_ACTIVE');

    const unknown = await staff.get('/api/staff/bookings/999999/pickup');
    expect(unknown.status).toBe(404);
  });
});
