import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { resetDb } from '../helpers/resetDb.js';
import { clubTime } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';

// FR-23, BR-11: the rental history of each item and of each player.
describe('rental history', () => {
  let ada;
  let manager;
  let item;
  let unused;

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

  beforeAll(async () => {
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
    item = await prisma.equipmentItem.create({
      data: { typeId: racket.id, code: 'RKT-01', status: 'DAMAGED' },
    });
    unused = await prisma.equipmentItem.create({
      data: { typeId: racket.id, code: 'RKT-02' },
    });
    ada = await createUser('Ada', 'PLAYER');
    await createUser('Max', 'EQUIPMENT_MANAGER');
    manager = await loginAs('max@example.com');

    const rent = async (day, booker, rental) => {
      const booking = await prisma.booking.create({
        data: {
          courtId: court.id,
          createdById: ada.id,
          startTime: clubTime(day, '18:00'),
          endTime: clubTime(day, '19:00'),
          courtPrice: 40,
          ...booker,
        },
      });
      await prisma.rental.create({
        data: {
          bookingId: booking.id,
          itemId: item.id,
          pickedUpAt: clubTime(day, '17:55'),
          returnedAt: clubTime(day, '19:05'),
          ...rental,
        },
      });
    };
    await rent(
      '2026-11-20',
      { userId: ada.id },
      { returnCondition: 'DAMAGED', feeCharged: 60 },
    );
    await rent(
      '2026-11-25',
      { guestName: 'John Guest', guestPhone: '0699999999' },
      { returnCondition: 'OK' },
    );
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('lists every rental of an item, the most recent first', async () => {
    const res = await manager.get(
      `/api/admin/equipment-items/${item.id}/history`,
    );

    expect(res.status).toBe(200);
    expect(res.body.item).toEqual({
      id: item.id,
      code: 'RKT-01',
      typeName: 'Racket',
    });
    expect(res.body.rentals.map((r) => r.player)).toEqual([
      'John Guest',
      'Ada Test',
    ]);
    expect(res.body.rentals[1]).toMatchObject({
      date: '2026-11-20',
      start: '18:00',
      courtName: 'Court 1',
      playerId: ada.id,
      pickedUpAt: '2026-11-20T17:55',
      returnedAt: '2026-11-20T19:05',
      returnCondition: 'DAMAGED',
      incident: true,
      feeCharged: '60.00',
    });
    expect(res.body.rentals[0]).toMatchObject({
      playerId: null,
      returnCondition: 'OK',
      incident: false,
    });
  });

  it('is empty for an item never rented', async () => {
    const res = await manager.get(
      `/api/admin/equipment-items/${unused.id}/history`,
    );
    expect(res.body.rentals).toEqual([]);
  });

  it('lists the rentals and incidents of a player', async () => {
    const res = await manager.get(`/api/admin/players/${ada.id}/rentals`);

    expect(res.status).toBe(200);
    expect(res.body.player).toEqual({
      id: ada.id,
      firstName: 'Ada',
      lastName: 'Test',
    });
    expect(res.body.rentals).toHaveLength(1);
    expect(res.body.rentals[0]).toMatchObject({
      code: 'RKT-01',
      returnCondition: 'DAMAGED',
      incident: true,
    });
  });

  it('answers 404 for an unknown item or player', async () => {
    const noItem = await manager.get('/api/admin/equipment-items/999/history');
    const badItem = await manager.get('/api/admin/equipment-items/x/history');
    const noPlayer = await manager.get('/api/admin/players/999/rentals');

    expect(noItem.body.error.code).toBe('ITEM_NOT_FOUND');
    expect(badItem.body.error.code).toBe('ITEM_NOT_FOUND');
    expect(noPlayer.body.error.code).toBe('PLAYER_NOT_FOUND');
  });
});
