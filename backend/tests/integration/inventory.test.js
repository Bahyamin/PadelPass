import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { resetDb } from '../helpers/resetDb.js';
import { addDays, clubToday } from '../../src/utils/time.js';

const PASSWORD = 'padel1234';
const day = addDays(clubToday(), 1);

// FR-26, UC-13, AC-18: the equipment manager manages the equipment types and
// their items; the stock available for rental follows the items.
describe('equipment inventory', () => {
  let manager;
  let racket;

  // Available quantity of a type for a slot of tomorrow (FR-17).
  const availableOf = async (name) => {
    const res = await request(app)
      .get('/api/equipment/availability')
      .query({ date: day, start: '10:00', duration: 60 });
    return res.body.equipment.find((e) => e.name === name).available;
  };

  const addItem = (code, typeId = racket.id) =>
    manager.post('/api/admin/equipment-items').send({ typeId, code });

  beforeAll(async () => {
    await resetDb();
    await prisma.user.create({
      data: {
        firstName: 'Max',
        lastName: 'Test',
        email: 'max@example.com',
        phone: '0612345678',
        passwordHash: await bcrypt.hash(PASSWORD, 4),
        role: 'EQUIPMENT_MANAGER',
        isVerified: true,
      },
    });
    manager = request.agent(app);
    await manager
      .post('/api/auth/login')
      .send({ email: 'max@example.com', password: PASSWORD });

    const res = await manager.post('/api/admin/equipment-types').send({
      name: 'Racket',
      category: 'RACKET',
      rentalPrice: 4,
      damageFee: 60,
    });
    racket = res.body;
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('creates an equipment type and refuses a second one with the same name', async () => {
    expect(racket).toEqual({
      id: expect.any(Number),
      name: 'Racket',
      category: 'RACKET',
      rentalPrice: '4.00',
      damageFee: '60.00',
      isActive: true,
      items: [],
    });

    const again = await manager.post('/api/admin/equipment-types').send({
      name: 'Racket',
      category: 'RACKET',
      rentalPrice: 5,
      damageFee: 50,
    });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('EQUIPMENT_TYPE_NAME_TAKEN');

    const wrong = await manager.post('/api/admin/equipment-types').send({
      name: 'Shoes',
      category: 'SHOES',
      rentalPrice: -1,
      damageFee: 40,
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.field).toBe('rentalPrice');
  });

  it('edits the name, category, rental price and damage fee of a type', async () => {
    const res = await manager
      .patch(`/api/admin/equipment-types/${racket.id}`)
      .send({ category: 'RACKETS', rentalPrice: 4.5, damageFee: 65 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Racket',
      category: 'RACKETS',
      rentalPrice: '4.50',
      damageFee: '65.00',
    });

    const unknown = await manager
      .patch('/api/admin/equipment-types/9999')
      .send({ name: 'Ghost' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EQUIPMENT_TYPE_NOT_FOUND');
  });

  it('adds an item with a unique code, which increases the available quantity (AC-18)', async () => {
    expect(await availableOf('Racket')).toBe(0);

    const res = await addItem(' rkt-01 ');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ code: 'RKT-01', status: 'AVAILABLE' });
    expect(await availableOf('Racket')).toBe(1);

    const again = await addItem('RKT-01');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ITEM_CODE_TAKEN');

    const noType = await addItem('XXX-01', 9999);
    expect(noType.status).toBe(404);
    expect(noType.body.error.code).toBe('EQUIPMENT_TYPE_NOT_FOUND');

    const list = await manager.get('/api/admin/equipment-types');
    expect(list.body[0].items.map((i) => i.code)).toEqual(['RKT-01']);
  });

  it('changes the status of an item: MAINTENANCE takes it out of the stock, AVAILABLE puts it back', async () => {
    const { body: item } = await addItem('RKT-02');
    const before = await availableOf('Racket');

    const out = await manager
      .patch(`/api/admin/equipment-items/${item.id}`)
      .send({ status: 'MAINTENANCE' });
    expect(out.status).toBe(200);
    expect(out.body.status).toBe('MAINTENANCE');
    expect(await availableOf('Racket')).toBe(before - 1);

    const back = await manager
      .patch(`/api/admin/equipment-items/${item.id}`)
      .send({ status: 'AVAILABLE' });
    expect(back.body.status).toBe('AVAILABLE');
    expect(await availableOf('Racket')).toBe(before);
  });

  it('does not change a rented item, and never sets RENTED by hand', async () => {
    const { body: item } = await addItem('RKT-03');
    await prisma.equipmentItem.update({
      where: { id: item.id },
      data: { status: 'RENTED' },
    });

    const rented = await manager
      .patch(`/api/admin/equipment-items/${item.id}`)
      .send({ status: 'MAINTENANCE' });
    expect(rented.status).toBe(409);
    expect(rented.body.error.code).toBe('ITEM_RENTED');

    const byHand = await manager
      .patch(`/api/admin/equipment-items/${item.id}`)
      .send({ status: 'RENTED' });
    expect(byHand.status).toBe(400);

    const unknown = await manager
      .patch('/api/admin/equipment-items/9999')
      .send({ status: 'LOST' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('ITEM_NOT_FOUND');
  });
});
