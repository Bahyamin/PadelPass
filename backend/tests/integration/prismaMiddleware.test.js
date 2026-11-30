import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import app from '../../src/app.js';
import { prisma } from '../../src/config/db.js';
import { withMiddleware } from '../../src/config/prismaMiddleware.js';
import { resetDb } from '../helpers/resetDb.js';

const PASSWORD = 'padel1234';

// A user written directly in the database, like the seed does: without the
// checks of the API, only the middleware normalizes the email.
const createUser = async (email) =>
  prisma.user.create({
    data: {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email,
      phone: '0612345678',
      passwordHash: await bcrypt.hash(PASSWORD, 4), // low cost: faster tests
      isVerified: true,
    },
  });

describe('Prisma middleware (integration)', () => {
  beforeEach(() => resetDb());

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('stores the email of a new user in lowercase, without spaces', async () => {
    const user = await createUser('  Ada@Example.COM ');

    expect(user.email).toBe('ada@example.com');
    const [row] = await prisma.$queryRaw`SELECT email FROM users`;
    expect(row.email).toBe('ada@example.com');
  });

  it('finds a user whatever the case of the email looked up', async () => {
    const { id } = await createUser('ada@example.com');

    const found = await prisma.user.findUnique({
      where: { email: 'ADA@example.com ' },
    });
    expect(found.id).toBe(id);
  });

  it('refuses a second account with the same email in another case', async () => {
    await createUser('ada@example.com');

    await expect(createUser('ADA@EXAMPLE.com')).rejects.toMatchObject({
      code: 'P2002',
    });
    expect(await prisma.user.count()).toBe(1);
  });

  it('normalizes the email of an update and inside a transaction', async () => {
    const { id } = await createUser('ada@example.com');

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { email: 'Ada.L@Example.com' },
      });
    });
    const user = await prisma.user.findUnique({ where: { id } });
    expect(user.email).toBe('ada.l@example.com');
  });

  it('lets a user created outside the API log in with any case', async () => {
    await createUser('Ada@Example.com');

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it('logs the queries slower than the threshold', async () => {
    const log = vi.fn();
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL,
    });
    // Threshold 0 ms: every query is "slow", so each one is logged.
    const client = withMiddleware(new PrismaClient({ adapter }), {
      slowQueryMs: 0,
      log,
    });

    await client.court.findMany();
    await client.$disconnect();

    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^\[slow query\] Court\.findMany took \d+ ms$/),
    );
  });
});
