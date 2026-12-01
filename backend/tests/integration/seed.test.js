import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/config/db.js';
import { resetDb } from '../helpers/resetDb.js';

// PAD-12: "node prisma/seed.js --if-empty", run at each deployment.
const seed = () =>
  execFileSync('node', ['prisma/seed.js', '--if-empty'], {
    env: {
      ...process.env,
      SEED_ADMIN_PASSWORD: 'Admin1234',
      SEED_STAFF_PASSWORD: 'Staff1234',
    },
    encoding: 'utf8',
  });

describe('starting data of a deployment (seed --if-empty)', () => {
  beforeAll(resetDb);

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('fills an empty database', async () => {
    seed();

    expect(await prisma.court.count()).toBe(4);
    const users = await prisma.user.findMany({ orderBy: { id: 'asc' } });
    expect(users.map((u) => u.role)).toEqual(['ADMIN', 'STAFF']);
  }, 30000);

  it('changes nothing in a database already in use', async () => {
    await prisma.court.delete({ where: { name: 'Court 4' } });

    expect(seed()).toContain('Database not empty');
    expect(await prisma.court.count()).toBe(3);
  }, 30000);
});
