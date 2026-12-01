import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { clearBookings, resetDb } from '../helpers/resetDb.js';
import { addDays, clubTime, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const day = addDays(clubToday(), 3);

// FR-16, BR-08, UC-08, AC-16: the front desk books a court for a registered
// player or for a guest who calls; the rules of a booking apply, except the
// limit of active bookings, and the booking records who created it.
describe('booking on behalf of a player', () => {
  let ada;
  let sam;
  let staff;
  let court;

  const slot = (extra = {}) => ({
    courtId: court.id,
    date: day,
    start: '18:00',
    duration: 60,
    ...extra,
  });
  const book = (body) => staff.post('/api/staff/bookings').send(body);
  const search = (text) => staff.get('/api/users').query({ search: text });

  const createUser = async (firstName, lastName, extra = {}) =>
    prisma.user.create({
      data: {
        firstName,
        lastName,
        email: `${firstName.toLowerCase()}@example.com`,
        phone: '0612345678',
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        isVerified: true,
        ...extra,
      },
    });

  beforeAll(async () => {
    await resetDb();
    for (let dayOfWeek = 0; dayOfWeek <= 6; dayOfWeek++) {
      await prisma.openingHours.create({
        data: { dayOfWeek, openTime: '08:00', closeTime: '23:00' },
      });
      await prisma.pricingRule.create({
        data: {
          dayOfWeek,
          startTime: '08:00',
          endTime: '23:00',
          pricePerHour: 40,
          label: 'Test',
        },
      });
    }
    court = await prisma.court.create({ data: { name: 'Court 1' } });
    ada = await createUser('Ada', 'Lovelace', { phone: '0611223344' });
    await createUser('Bob', 'Martin');
    await createUser('Adam', 'Gone', { isActive: false });
    sam = await createUser('Sam', 'Desk', { role: 'STAFF' });
    staff = request.agent(app);
    await staff
      .post('/api/auth/login')
      .send({ email: 'sam@example.com', password: PASSWORD });
  });

  afterEach(async () => {
    await clearBookings();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('finds active players by name, email or phone', async () => {
    const names = async (text) =>
      (await search(text)).body.map((p) => p.firstName);

    expect(await names('love')).toEqual(['Ada']);
    expect(await names('ada lovelace')).toEqual(['Ada']);
    expect(await names('BOB@EXAMPLE')).toEqual(['Bob']);
    expect(await names('061122')).toEqual(['Ada']);
    // Staff accounts and deactivated players are not found.
    expect(await names('sam')).toEqual([]);
    expect(await names('adam')).toEqual([]);

    const [found] = (await search('ada')).body;
    expect(found).toEqual({
      id: ada.id,
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '0611223344',
    });

    const tooShort = await search('a');
    expect(tooShort.status).toBe(400);
  });

  it('books for a registered player and records who created the booking', async () => {
    const res = await book(slot({ playerId: ada.id }));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      courtName: 'Court 1',
      date: day,
      start: '18:00',
      end: '19:00',
      status: 'CONFIRMED',
      paymentStatus: 'UNPAID',
      totalPrice: '40.00',
      player: { id: ada.id, firstName: 'Ada' },
      guest: null,
      createdById: sam.id,
    });
    const saved = await prisma.booking.findUnique({
      where: { id: res.body.id },
    });
    expect(saved).toMatchObject({ userId: ada.id, createdById: sam.id });
  });

  it('books for a guest with a name and a phone number, shown in the planning (AC-16)', async () => {
    const res = await book(
      slot({ guest: { name: 'John Guest', phone: '0699999999' } }),
    );

    expect(res.status).toBe(201);
    expect(res.body.guest).toEqual({ name: 'John Guest', phone: '0699999999' });
    const saved = await prisma.booking.findUnique({
      where: { id: res.body.id },
    });
    expect(saved).toMatchObject({
      userId: null,
      guestName: 'John Guest',
      guestPhone: '0699999999',
      createdById: sam.id,
    });

    const planning = await staff
      .get('/api/staff/planning')
      .query({ date: day });
    expect(JSON.stringify(planning.body)).toContain('John Guest');
  });

  it('does not apply the limit of active bookings', async () => {
    for (const start of ['09:00', '10:00', '11:00']) {
      await prisma.booking.create({
        data: {
          courtId: court.id,
          userId: ada.id,
          createdById: ada.id,
          startTime: clubTime(day, start),
          endTime: clubTime(day, `${start.slice(0, 2)}:30`),
          courtPrice: 20,
        },
      });
    }

    const res = await book(slot({ playerId: ada.id }));

    expect(res.status).toBe(201);
    expect(await prisma.booking.count({ where: { userId: ada.id } })).toBe(4);
  });

  it('applies the other rules of a booking: free slot, future, opening hours', async () => {
    await book(slot({ playerId: ada.id }));

    const taken = await book(
      slot({ guest: { name: 'John Guest', phone: '0699999999' } }),
    );
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('SLOT_UNAVAILABLE');

    const past = await book(
      slot({ date: addDays(clubToday(), -1), playerId: ada.id }),
    );
    expect(past.body.error.code).toBe('SLOT_IN_PAST');

    const late = await book(slot({ start: '22:30', playerId: ada.id }));
    expect(late.body.error.code).toBe('OUTSIDE_OPENING_HOURS');
  });

  it('refuses an unknown player, and a booking with both or none of player and guest', async () => {
    const unknown = await book(slot({ playerId: 999999 }));
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('PLAYER_NOT_FOUND');

    const both = await book(
      slot({ playerId: ada.id, guest: { name: 'John', phone: '0699999999' } }),
    );
    expect(both.status).toBe(400);
    const none = await book(slot());
    expect(none.status).toBe(400);
    const noPhone = await book(slot({ guest: { name: 'John' } }));
    expect(noPhone.status).toBe(400);

    expect(await prisma.booking.count()).toBe(0);
  });
});
