import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { resetDb } from '../helpers/resetDb.js';
import { addDays, clubTime, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const today = clubToday();

// FR-05, NFR-10, AC-15: a player downloads their data and deletes their
// account; the account is anonymised and the bookings stay for the
// statistics, without personal data.
describe('my data (/api/users/me/export, DELETE /api/users/me)', () => {
  let ada;
  let agent;
  let pastBooking;
  let nextBooking;

  const login = async (email) => {
    const session = request.agent(app);
    const res = await session
      .post('/api/auth/login')
      .send({ email, password: PASSWORD });
    return { session, res };
  };

  beforeEach(async () => {
    await resetDb();
    const court = await prisma.court.create({ data: { name: 'Court 1' } });
    const racket = await prisma.equipmentType.create({
      data: {
        name: 'Racket',
        category: 'RACKET',
        rentalPrice: 4,
        damageFee: 60,
      },
    });
    ada = await prisma.user.create({
      data: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        phone: '0612345678',
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        isVerified: true,
        consentAt: new Date('2026-11-01T10:00:00Z'),
      },
    });
    const booking = (day, extra = {}) =>
      prisma.booking.create({
        data: {
          courtId: court.id,
          userId: ada.id,
          createdById: ada.id,
          startTime: clubTime(day, '18:00'),
          endTime: clubTime(day, '19:00'),
          courtPrice: 40,
          ...extra,
        },
      });
    pastBooking = await booking(addDays(today, -3), {
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      equipment: { create: [{ typeId: racket.id, quantity: 2, unitPrice: 4 }] },
    });
    nextBooking = await booking(addDays(today, 3));
    ({ session: agent } = await login('ada@example.com'));
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('downloads a JSON file with my profile and my bookings', async () => {
    const res = await agent.get('/api/users/me/export');

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="?padelpass-my-data\.json"?$/,
    );
    expect(res.body.profile).toMatchObject({
      id: ada.id,
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '0612345678',
      consentAt: '2026-11-01T10:00:00.000Z',
    });
    expect(res.body.bookings.map((b) => [b.id, b.status])).toEqual([
      [pastBooking.id, 'COMPLETED'],
      [nextBooking.id, 'CONFIRMED'],
    ]);
    expect(res.body.bookings[0]).toMatchObject({
      courtName: 'Court 1',
      equipment: [{ name: 'Racket', quantity: 2, unitPrice: '4.00' }],
      totalPrice: '48.00',
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('anonymises my account, keeps my past bookings, cancels the upcoming ones and logs me out', async () => {
    const { session: otherSession } = await login('ada@example.com');
    // A failed login since: kept per email (RULE-11).
    await prisma.loginAttempt.create({
      data: { email: 'ada@example.com', failedCount: 1 },
    });

    const res = await agent
      .delete('/api/users/me')
      .send({ password: PASSWORD });

    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(/^token=;/);

    // AC-15: no personal data of the player remains in the database.
    const user = await prisma.user.findUnique({ where: { id: ada.id } });
    expect(user).toMatchObject({
      firstName: 'Deleted',
      lastName: 'account',
      email: `deleted-${ada.id}@anonymised.invalid`,
      phone: '',
      passwordHash: '',
      isActive: false,
      consentAt: null,
    });
    const everything = JSON.stringify([
      await prisma.user.findMany(),
      await prisma.loginAttempt.findMany(),
      await prisma.emailVerificationToken.findMany(),
      await prisma.passwordResetToken.findMany(),
    ]);
    for (const personal of [
      'Ada',
      'Lovelace',
      'ada@example.com',
      '0612345678',
    ]) {
      expect(everything).not.toContain(personal);
    }

    // The bookings stay for the statistics; the upcoming one frees its court.
    const bookings = await prisma.booking.findMany({ orderBy: { id: 'asc' } });
    expect(bookings.map((b) => [b.userId, b.status])).toEqual([
      [ada.id, 'COMPLETED'],
      [ada.id, 'CANCELLED'],
    ]);

    // Logged out everywhere, and the old credentials do not work any more.
    expect((await agent.get('/api/users/me')).status).toBe(401);
    expect((await otherSession.get('/api/users/me')).status).toBe(401);
    const { res: again } = await login('ada@example.com');
    expect(again.status).toBe(401);
  });

  it('refuses a wrong password, and the account of a staff member', async () => {
    const wrong = await agent
      .delete('/api/users/me')
      .send({ password: 'nope1234' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error).toMatchObject({
      code: 'WRONG_PASSWORD',
      field: 'password',
    });
    const missing = await agent.delete('/api/users/me').send({});
    expect(missing.status).toBe(400);
    expect(
      (await prisma.user.findUnique({ where: { id: ada.id } })).email,
    ).toBe('ada@example.com');

    await prisma.user.update({
      where: { id: ada.id },
      data: { role: 'STAFF' },
    });
    const { session: staff } = await login('ada@example.com');
    const refused = await staff
      .delete('/api/users/me')
      .send({ password: PASSWORD });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('STAFF_ACCOUNT');
  });
});
