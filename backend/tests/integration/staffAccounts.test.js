import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { resetDb } from '../helpers/resetDb.js';

const PASSWORD = 'padel1234';
const NEW_PASSWORD = 'Desk1234';

// FR-06, BR-02, UC-16: the administrator creates staff accounts with a role,
// changes their role or deactivates them; a deactivated account cannot log
// in.
describe('staff accounts (/api/admin/staff)', () => {
  let admin;
  let adminId;
  let ada;

  const account = (email, role = 'STAFF') => ({
    firstName: 'Lea',
    lastName: email.split('@')[0],
    email,
    phone: '0633333333',
    password: NEW_PASSWORD,
    role,
  });

  const login = async (email, password = NEW_PASSWORD) => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password });
    return { agent, res };
  };

  beforeAll(async () => {
    await resetDb();
    const passwordHash = await bcrypt.hash(PASSWORD, 4);
    ({ id: adminId } = await prisma.user.create({
      data: {
        firstName: 'Alice',
        lastName: 'Admin',
        email: 'alice@example.com',
        phone: '0600000000',
        passwordHash,
        role: 'ADMIN',
        isVerified: true,
      },
    }));
    ada = await prisma.user.create({
      data: {
        firstName: 'Ada',
        lastName: 'Player',
        email: 'ada@example.com',
        phone: '0612345678',
        passwordHash,
        isVerified: true,
      },
    });
    ({ agent: admin } = await login('alice@example.com', PASSWORD));
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('creates an account with each role, which can log in at once', async () => {
    for (const [email, role] of [
      ['desk@example.com', 'STAFF'],
      ['stock@example.com', 'EQUIPMENT_MANAGER'],
      ['boss@example.com', 'ADMIN'],
    ]) {
      const res = await admin
        .post('/api/admin/staff')
        .send(account(email, role));
      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        firstName: 'Lea',
        lastName: email.split('@')[0],
        email,
        phone: '0633333333',
        role,
        isActive: true,
      });

      const { res: loggedIn } = await login(email);
      expect(loggedIn.status).toBe(200);
      expect(loggedIn.body.role).toBe(role);
    }
  });

  it('refuses an email already used, the role PLAYER and a weak password', async () => {
    const taken = await admin
      .post('/api/admin/staff')
      .send(account('ada@example.com'));
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('EMAIL_ALREADY_USED');

    const player = await admin
      .post('/api/admin/staff')
      .send(account('new@example.com', 'PLAYER'));
    expect(player.status).toBe(400);
    expect(player.body.error.field).toBe('role');

    const weak = await admin
      .post('/api/admin/staff')
      .send({ ...account('new@example.com'), password: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.body.error.field).toBe('password');
  });

  it('lists the staff accounts with name, email, role and status, not the players', async () => {
    const res = await admin.get('/api/admin/staff');

    expect(res.status).toBe(200);
    expect(res.body.map((a) => a.email)).not.toContain('ada@example.com');
    expect(res.body.find((a) => a.email === 'stock@example.com')).toMatchObject(
      {
        firstName: 'Lea',
        lastName: 'stock',
        role: 'EQUIPMENT_MANAGER',
        isActive: true,
      },
    );
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('changes the role of an account: its open sessions end, the new role applies at the next login', async () => {
    const { agent: desk } = await login('desk@example.com');
    const { id } = (await desk.get('/api/users/me')).body;

    const res = await admin
      .patch(`/api/admin/staff/${id}`)
      .send({ role: 'EQUIPMENT_MANAGER' });

    expect(res.status).toBe(200);
    expect(res.body.role).toBe('EQUIPMENT_MANAGER');
    expect((await desk.get('/api/users/me')).status).toBe(401);
    const { res: again } = await login('desk@example.com');
    expect(again.body.role).toBe('EQUIPMENT_MANAGER');
  });

  it('deactivates an account, which cannot log in any more, and reactivates it', async () => {
    const { agent: stock } = await login('stock@example.com');
    const { id } = (await stock.get('/api/users/me')).body;

    const res = await admin
      .patch(`/api/admin/staff/${id}`)
      .send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);

    expect((await stock.get('/api/users/me')).status).toBe(401);
    const { res: refused } = await login('stock@example.com');
    expect(refused.status).toBe(401);
    expect(refused.body.error.code).toBe('INVALID_CREDENTIALS');

    await admin.patch(`/api/admin/staff/${id}`).send({ isActive: true });
    const { res: back } = await login('stock@example.com');
    expect(back.status).toBe(200);
  });

  it('refuses to change a player, an unknown account or the own account of the administrator', async () => {
    const player = await admin
      .patch(`/api/admin/staff/${ada.id}`)
      .send({ role: 'STAFF' });
    expect(player.status).toBe(404);
    expect(player.body.error.code).toBe('STAFF_NOT_FOUND');

    const unknown = await admin
      .patch('/api/admin/staff/999999')
      .send({ isActive: false });
    expect(unknown.status).toBe(404);

    const own = await admin
      .patch(`/api/admin/staff/${adminId}`)
      .send({ isActive: false });
    expect(own.status).toBe(409);
    expect(own.body.error.code).toBe('OWN_ACCOUNT');
    expect(
      (await prisma.user.findUnique({ where: { id: adminId } })).isActive,
    ).toBe(true);
  });
});
