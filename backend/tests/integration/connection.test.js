import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../../src/config/db.js';
import { connectToDb } from '../../src/config/connection.js';

// connectToDb against the real test database (PostgreSQL of docker compose).
describe('connectToDb (integration)', () => {
  it('connects to the test database and logs its name', async () => {
    const log = vi.fn();

    await expect(connectToDb(prisma, log)).resolves.toBe('padelpass_test');
    expect(log).toHaveBeenCalledWith('Connected to PostgreSQL: padelpass_test');
  });

  it('reaches the tables created by the migrations', async () => {
    await connectToDb(prisma, () => {});

    const tables = await prisma.$queryRaw`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
    expect(tables.map((t) => t.tablename)).toEqual(
      expect.arrayContaining(['users', 'courts', 'bookings', 'settings']),
    );
  });
});
