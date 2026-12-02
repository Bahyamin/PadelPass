import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { resetDb } from '../helpers/resetDb.js';
import { addDays, clubTime, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const today = clubToday();
const day = addDays(today, -3);

// FR-28, UC-17, AC-11: the indicators of a period for the administrator.
describe('dashboard (/api/admin/dashboard)', () => {
  let admin;
  let ada;
  let court1;

  const createUser = async (firstName, role) =>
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

  const loginAs = async (email) => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email, password: PASSWORD });
    return agent;
  };

  const booking = (court, onDay, start, end, extra = {}) =>
    prisma.booking.create({
      data: {
        courtId: court.id,
        userId: ada.id,
        createdById: ada.id,
        startTime: clubTime(onDay, start),
        endTime: clubTime(onDay, end),
        courtPrice: 40,
        ...extra,
      },
    });

  const get = (query = '') => admin.get(`/api/admin/dashboard${query}`);

  beforeAll(async () => {
    await resetDb();
    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek++) {
      await prisma.openingHours.create({
        data: { dayOfWeek, openTime: '08:00', closeTime: '23:00' },
      });
      await prisma.pricingRule.createMany({
        data: [
          ['08:00', '17:00', 28, 'Off-peak'],
          ['17:00', '22:00', 40, 'Peak'],
          ['22:00', '23:00', 28, 'Off-peak'],
        ].map(([startTime, endTime, pricePerHour, label]) => ({
          dayOfWeek,
          startTime,
          endTime,
          pricePerHour,
          label,
        })),
      });
    }
    court1 = await prisma.court.create({ data: { name: 'Court 1' } });
    const old = await prisma.court.create({
      data: { name: 'Old court', isActive: false },
    });
    await prisma.court.create({ data: { name: 'Gone', isActive: false } });
    const racket = await prisma.equipmentType.create({
      data: {
        name: 'Racket',
        category: 'RACKET',
        rentalPrice: 4,
        damageFee: 60,
      },
    });
    const item = await prisma.equipmentItem.create({
      data: { typeId: racket.id, code: 'RKT-01' },
    });

    ada = await createUser('Ada', 'PLAYER');
    await createUser('Max', 'ADMIN');
    admin = await loginAs('max@example.com');

    const paid = await booking(court1, day, '18:00', '19:30', {
      paymentStatus: 'PAID',
      courtPrice: 60,
      feesTotal: 60,
      equipment: { create: [{ typeId: racket.id, quantity: 2, unitPrice: 4 }] },
    });
    await booking(court1, day, '10:00', '11:00');
    await booking(court1, day, '12:00', '13:00', { status: 'CANCELLED' });
    await booking(old, day, '12:00', '13:30');
    await booking(court1, addDays(day, 1), '12:00', '13:00');
    await prisma.rental.create({
      data: {
        bookingId: paid.id,
        itemId: item.id,
        pickedUpAt: clubTime(day, '17:55'),
        returnedAt: clubTime(day, '19:40'),
        returnCondition: 'DAMAGED',
        feeCharged: 60,
      },
    });
    // The player deletes the account: the bookings still count.
    await prisma.user.update({
      where: { id: ada.id },
      data: { isActive: false },
    });
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('gives the indicators of the chosen day', async () => {
    const res = await get(`?from=${day}&to=${day}`);

    expect(res.status).toBe(200);
    expect(res.body.courts.map((c) => c.name)).toEqual([
      'Court 1',
      'Old court',
    ]);
    // 90 peak minutes of 300, 60 off-peak of 600, 150 of 900.
    expect(res.body.courts[0].occupancy).toMatchObject({
      overall: { bookedMinutes: 150, openMinutes: 900, rate: 16.7 },
      peak: { rate: 30 },
      offPeak: { rate: 10 },
    });
    expect(res.body).toMatchObject({
      bookings: 3,
      cancellations: 1,
      rentals: 1,
      incidents: 1,
      revenue: { total: '208.00', paid: '128.00' },
    });
  });

  it('shows the last 30 days by default', async () => {
    const res = await get();

    expect(res.body.from).toBe(addDays(today, -29));
    expect(res.body.to).toBe(today);
    expect(res.body.bookings).toBe(4);
  });

  it('refuses an invalid period', async () => {
    const results = await Promise.all([
      get('?from=2026-02-30'),
      get('?to=tomorrow'),
      get(`?from=${today}&to=${day}`),
      get('?from=2024-01-01&to=2026-01-01'),
    ]);

    expect(results.map((r) => r.status)).toEqual([400, 400, 400, 400]);
    expect(results.map((r) => r.body.error.code)).toEqual([
      'VALIDATION_ERROR',
      'VALIDATION_ERROR',
      'INVALID_PERIOD',
      'INVALID_PERIOD',
    ]);
  });
});
