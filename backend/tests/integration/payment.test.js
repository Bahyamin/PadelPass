import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { clearBookings, resetDb } from '../helpers/resetDb.js';
import { addDays, clubTime, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const day = addDays(clubToday(), 1);

// FR-29, UC-12: the front desk marks a booking as paid; the amount due is the
// court price + the rental prices + the damage fees, and an audit line
// records who did it and when.
describe('mark a booking as paid', () => {
  let ada;
  let sam;
  let staff;
  let court;
  let racket;

  // Ada's booking: court 60.00 + 2 rackets at 4.00 + damage fees 60.00.
  const booking = (extra = {}) =>
    prisma.booking.create({
      data: {
        courtId: court.id,
        userId: ada.id,
        createdById: ada.id,
        startTime: clubTime(day, '18:00'),
        endTime: clubTime(day, '19:30'),
        courtPrice: 60,
        feesTotal: 60,
        equipment: {
          create: [{ typeId: racket.id, quantity: 2, unitPrice: 4 }],
        },
        ...extra,
      },
    });

  const pay = (id) => staff.post(`/api/staff/bookings/${id}/payment`);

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
    sam = await user('Sam', 'STAFF');
    staff = request.agent(app);
    await staff
      .post('/api/auth/login')
      .send({ email: 'sam@example.com', password: PASSWORD });
  });

  afterEach(async () => {
    await prisma.auditLog.deleteMany();
    await clearBookings();
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('marks the booking as PAID and records who did it, when and the amount due', async () => {
    const { id } = await booking();

    const res = await pay(id);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      paymentStatus: 'PAID',
      courtPrice: '60.00',
      equipmentPrice: '8.00',
      feesTotal: '60.00',
      totalPrice: '128.00',
      payment: { amount: '128.00', paidBy: 'Sam Test' },
    });
    expect(res.body.payment.paidAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

    const [line] = await prisma.auditLog.findMany();
    expect(line).toMatchObject({
      userId: sam.id,
      action: 'PAY',
      entity: 'bookings',
      entityId: id,
      details: { amount: '128.00' },
    });

    // The booking details show the payment too.
    const details = await staff.get(`/api/bookings/${id}`);
    expect(details.body.payment).toEqual(res.body.payment);
  });

  it('refuses a booking already paid, cancelled or unknown', async () => {
    const paid = await booking({ paymentStatus: 'PAID' });
    const again = await pay(paid.id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_PAID');

    const cancelled = await booking({
      status: 'CANCELLED',
      startTime: clubTime(day, '10:00'),
      endTime: clubTime(day, '11:00'),
    });
    const refused = await pay(cancelled.id);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('BOOKING_NOT_ACTIVE');

    const unknown = await pay(999999);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('BOOKING_NOT_FOUND');

    expect(await prisma.auditLog.count()).toBe(0);
  });

  it('records one payment only when two desks mark the booking at the same time', async () => {
    const { id } = await booking();

    const answers = await Promise.all([pay(id), pay(id)]);

    expect(answers.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.auditLog.count()).toBe(1);
  });
});
