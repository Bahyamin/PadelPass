import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
  vi,
} from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { clearBookings, resetDb } from '../helpers/resetDb.js';
import { mailer } from '../../src/modules/notifications/mailer.js';
import { bookingEmailsService } from '../../src/modules/notifications/bookingEmails.service.js';
import { addDays, clubTime, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const day = addDays(clubToday(), 3);
const HOUR = 60 * 60 * 1000;

// FR-15, RULE-06, AC-08, UC-06: a player changes the slot of a booking or
// cancels it up to 24 hours before its start; staff can at any time.
describe('change or cancel a booking', () => {
  let ada;
  let bob;
  let court1;
  let court2;
  let racket;
  const agents = {};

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

  // A confirmed booking of `user` from `start` (a Date), 90 minutes.
  const savedBooking = (user, start, extra = {}) =>
    prisma.booking.create({
      data: {
        courtId: court1.id,
        userId: user.id,
        createdById: user.id,
        startTime: start,
        endTime: new Date(start.getTime() + 1.5 * HOUR),
        courtPrice: 60,
        ...extra,
      },
    });

  const at = (time, onDay = day) => clubTime(onDay, time);

  const move = (agent, id, body) =>
    agent.patch(`/api/bookings/${id}`).send({
      courtId: court1.id,
      date: day,
      start: '18:00',
      duration: 90,
      ...body,
    });

  const cancel = (agent, id) => agent.post(`/api/bookings/${id}/cancel`);

  const emailsOfType = async (type) => {
    await bookingEmailsService.settle();
    return prisma.notification.count({ where: { type } });
  };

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
    court1 = await prisma.court.create({ data: { name: 'Court 1' } });
    court2 = await prisma.court.create({ data: { name: 'Court 2' } });
    racket = await prisma.equipmentType.create({
      data: {
        name: 'Racket',
        category: 'RACKET',
        rentalPrice: 4,
        damageFee: 60,
      },
    });
    await prisma.equipmentItem.createMany({
      data: [
        { typeId: racket.id, code: 'RKT-01' },
        { typeId: racket.id, code: 'RKT-02' },
      ],
    });
    ada = await createUser('Ada');
    bob = await createUser('Bob');
    const staff = await createUser('Sam', 'STAFF');
    for (const user of [ada, bob, staff]) {
      agents[user.firstName] = request.agent(app);
      await agents[user.firstName]
        .post('/api/auth/login')
        .send({ email: user.email, password: PASSWORD });
    }
  });

  beforeEach(() => {
    vi.spyOn(mailer, 'send').mockResolvedValue({});
  });

  afterEach(async () => {
    await clearBookings();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe('cancel', () => {
    it('cancels a booking more than 24 hours ahead: the slot is free again and an email is sent', async () => {
      const booking = await savedBooking(ada, at('18:00'));

      const res = await cancel(agents.Ada, booking.id);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: booking.id, status: 'CANCELLED' });
      const saved = await prisma.booking.findUnique({
        where: { id: booking.id },
      });
      expect(saved.status).toBe('CANCELLED'); // kept, never deleted
      expect(await emailsOfType('BOOKING_CANCELLATION')).toBe(1);
      expect(
        await prisma.auditLog.count({
          where: { action: 'CANCEL', entityId: booking.id },
        }),
      ).toBe(1);

      // The slot can be booked again at once.
      const again = await agents.Bob.post('/api/bookings').send({
        courtId: court1.id,
        date: day,
        start: '18:00',
        duration: 90,
      });
      expect(again.status).toBe(201);
    });

    it('refuses a player less than 24 hours before the start and gives the phone of the club', async () => {
      const booking = await savedBooking(ada, new Date(Date.now() + 5 * HOUR));

      const res = await cancel(agents.Ada, booking.id);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CHANGE_DEADLINE_PASSED');
      expect(res.body.error.message).toBe(
        'A booking can be changed or cancelled online up to 24 hours before ' +
          'its start. Please call the club: 01 23 45 67 89',
      );
      const saved = await prisma.booking.findUnique({
        where: { id: booking.id },
      });
      expect(saved.status).toBe('CONFIRMED');
    });

    it('lets staff cancel any booking at any time', async () => {
      const booking = await savedBooking(ada, new Date(Date.now() + 1 * HOUR));

      const res = await cancel(agents.Sam, booking.id);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('CANCELLED');
    });

    it('answers 404 for the booking of another player and 409 when it is already cancelled', async () => {
      const booking = await savedBooking(ada, at('18:00'));

      const other = await cancel(agents.Bob, booking.id);
      expect(other.status).toBe(404);
      expect(other.body.error.code).toBe('BOOKING_NOT_FOUND');

      expect((await cancel(agents.Ada, booking.id)).status).toBe(200);
      const twice = await cancel(agents.Ada, booking.id);
      expect(twice.status).toBe(409);
      expect(twice.body.error.code).toBe('BOOKING_NOT_ACTIVE');
      expect(await emailsOfType('BOOKING_CANCELLATION')).toBe(1);
    });
  });

  describe('change the slot', () => {
    it('moves a booking to another free slot, with the new price, and emails the player', async () => {
      const booking = await savedBooking(ada, at('18:00'));

      const res = await move(agents.Ada, booking.id, {
        courtId: court2.id,
        start: '10:00',
        duration: 60,
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: booking.id,
        courtName: 'Court 2',
        date: day,
        start: '10:00',
        end: '11:00',
        duration: 60,
        status: 'CONFIRMED',
        courtPrice: '40.00',
        totalPrice: '40.00',
      });
      expect(await emailsOfType('BOOKING_UPDATE')).toBe(1);

      // The old slot is free again.
      const old = await agents.Bob.post('/api/bookings').send({
        courtId: court1.id,
        date: day,
        start: '18:00',
        duration: 90,
      });
      expect(old.status).toBe(201);
    });

    it('can move a booking by 30 minutes over its own old slot', async () => {
      const booking = await savedBooking(ada, at('18:00'));

      const res = await move(agents.Ada, booking.id, { start: '18:30' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ start: '18:30', end: '20:00' });
    });

    it('keeps the booking when the new slot is taken, closed or outside the opening hours', async () => {
      const booking = await savedBooking(ada, at('18:00'));
      await savedBooking(bob, at('10:00'), { courtId: court2.id });

      const taken = await move(agents.Ada, booking.id, {
        courtId: court2.id,
        start: '10:30',
      });
      expect(taken.status).toBe(409);
      expect(taken.body.error.code).toBe('SLOT_UNAVAILABLE');

      const late = await move(agents.Ada, booking.id, { start: '22:00' });
      expect(late.status).toBe(400);
      expect(late.body.error.code).toBe('OUTSIDE_OPENING_HOURS');

      const same = await move(agents.Ada, booking.id, {});
      expect(same.status).toBe(400);
      expect(same.body.error.code).toBe('SAME_SLOT');

      const saved = await prisma.booking.findUnique({
        where: { id: booking.id },
      });
      expect(saved.courtId).toBe(court1.id);
      expect(saved.startTime).toEqual(at('18:00'));
      expect(await emailsOfType('BOOKING_UPDATE')).toBe(0);
    });

    it('moves the reserved equipment too, only if it is available in the new slot', async () => {
      const booking = await savedBooking(ada, at('18:00'), {
        equipment: {
          create: [{ typeId: racket.id, quantity: 2, unitPrice: 3.5 }],
        },
      });
      // At 10:00, Bob already has 1 of the 2 rackets.
      await savedBooking(bob, at('10:00'), {
        courtId: court2.id,
        equipment: {
          create: [{ typeId: racket.id, quantity: 1, unitPrice: 4 }],
        },
      });

      const refused = await move(agents.Ada, booking.id, { start: '10:00' });
      expect(refused.status).toBe(409);
      expect(refused.body.error.code).toBe('EQUIPMENT_UNAVAILABLE');

      const moved = await move(agents.Ada, booking.id, { start: '14:00' });
      expect(moved.status).toBe(200);
      // The equipment keeps the price of the day it was reserved.
      expect(moved.body.equipment).toEqual([
        { typeId: racket.id, name: 'Racket', quantity: 2, unitPrice: '3.50' },
      ]);
      expect(moved.body.totalPrice).toBe('67.00');
    });

    it('refuses a player less than 24 hours before the start, but not staff', async () => {
      const booking = await savedBooking(ada, new Date(Date.now() + 5 * HOUR));

      const player = await move(agents.Ada, booking.id, {});
      expect(player.status).toBe(409);
      expect(player.body.error.code).toBe('CHANGE_DEADLINE_PASSED');

      const staff = await move(agents.Sam, booking.id, {});
      expect(staff.status).toBe(200);
      expect(staff.body).toMatchObject({ date: day, start: '18:00' });
    });

    it('gives the free slot to only one of two simultaneous changes', async () => {
      const first = await savedBooking(ada, at('09:00'));
      const second = await savedBooking(bob, at('12:00'));

      const results = await Promise.all([
        move(agents.Ada, first.id, { courtId: court2.id }),
        move(agents.Bob, second.id, { courtId: court2.id }),
      ]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const refused = results.find((r) => r.status === 409);
      expect(refused.body.error.code).toBe('SLOT_UNAVAILABLE');
    });
  });

  it('tells My bookings until when each booking can be changed, and the phone of the club', async () => {
    await savedBooking(ada, at('18:00'));
    await savedBooking(ada, new Date(Date.now() + 5 * HOUR), {
      courtId: court2.id,
    });

    const res = await agents.Ada.get('/api/bookings/me');

    expect(res.body.clubPhone).toBe('01 23 45 67 89');
    expect(res.body.changeDeadlineHours).toBe(24);
    const [soon, later] = res.body.upcoming;
    expect(soon.canChange).toBe(false);
    expect(later).toMatchObject({
      canChange: true,
      changeDeadline: `${addDays(day, -1)}T18:00`,
    });
  });
});
