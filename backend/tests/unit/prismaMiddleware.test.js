import { describe, expect, it, vi } from 'vitest';
import {
  logSlowQueries,
  normalizeEmail,
  normalizeEmailArgs,
} from '../../src/config/prismaMiddleware.js';

describe('normalizeEmail', () => {
  it('removes the spaces and lowers the case', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
  });

  it('leaves a value that is not a string', () => {
    expect(normalizeEmail(undefined)).toBeUndefined();
    expect(normalizeEmail(null)).toBeNull();
  });
});

describe('normalizeEmailArgs (pre hook)', () => {
  it('normalizes the email of data, where, create and update', () => {
    const args = {
      where: { email: 'ADA@example.com' },
      create: { email: ' Ada@Example.com', firstName: 'Ada' },
      update: { email: 'NEW@example.com' },
    };
    expect(normalizeEmailArgs(args)).toEqual({
      where: { email: 'ada@example.com' },
      create: { email: 'ada@example.com', firstName: 'Ada' },
      update: { email: 'new@example.com' },
    });
  });

  it('normalizes each row of a createMany and the equals and OR conditions', () => {
    expect(
      normalizeEmailArgs({
        data: [{ email: 'A@x.com' }, { email: 'B@x.com' }],
      }),
    ).toEqual({ data: [{ email: 'a@x.com' }, { email: 'b@x.com' }] });
    expect(
      normalizeEmailArgs({
        where: { OR: [{ email: { equals: 'A@x.com' } }, { id: 3 }] },
      }),
    ).toEqual({ where: { OR: [{ email: { equals: 'a@x.com' } }, { id: 3 }] } });
  });

  it('does not change the arguments it receives', () => {
    const args = { where: { email: 'ADA@example.com' } };
    normalizeEmailArgs(args);
    expect(args.where.email).toBe('ADA@example.com');
  });

  it('leaves the queries without email alone', () => {
    expect(normalizeEmailArgs({ where: { id: 1 } })).toEqual({
      where: { id: 1 },
    });
    expect(normalizeEmailArgs()).toEqual({});
  });
});

describe('logSlowQueries (pre + post hook)', () => {
  // A fake clock: each call of now() moves forward by the next step.
  const clock = (...times) => {
    const values = [...times];
    return () => values.shift();
  };

  it('logs a query that takes as long as the threshold or more', async () => {
    const log = vi.fn();
    const hook = logSlowQueries({ thresholdMs: 500, log, now: clock(0, 640) });
    const query = vi.fn().mockResolvedValue(['row']);

    const result = await hook({
      model: 'Booking',
      operation: 'findMany',
      args: { where: { id: 1 } },
      query,
    });

    expect(result).toEqual(['row']);
    expect(query).toHaveBeenCalledWith({ where: { id: 1 } });
    expect(log).toHaveBeenCalledWith(
      '[slow query] Booking.findMany took 640 ms',
    );
  });

  it('says nothing for a fast query', async () => {
    const log = vi.fn();
    const hook = logSlowQueries({ thresholdMs: 500, log, now: clock(0, 12) });

    await hook({
      model: 'Court',
      operation: 'count',
      args: {},
      query: () => 4,
    });
    expect(log).not.toHaveBeenCalled();
  });

  it('still logs a slow query that fails, and passes its error on', async () => {
    const log = vi.fn();
    const hook = logSlowQueries({ thresholdMs: 500, log, now: clock(0, 900) });
    const error = new Error('deadlock');

    await expect(
      hook({
        model: 'Booking',
        operation: 'create',
        args: {},
        query: () => Promise.reject(error),
      }),
    ).rejects.toBe(error);
    expect(log).toHaveBeenCalledWith('[slow query] Booking.create took 900 ms');
  });
});
