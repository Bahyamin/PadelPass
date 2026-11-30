import { describe, expect, it, vi } from 'vitest';
import {
  connectionErrorReason,
  connectToDb,
} from '../../src/config/connection.js';

// connectToDb with a fake Prisma client: no database needed.
describe('connectToDb', () => {
  it('returns and logs the name of the database', async () => {
    const client = {
      $queryRaw: vi.fn().mockResolvedValue([{ name: 'padelpass' }]),
    };
    const log = vi.fn();

    await expect(connectToDb(client, log)).resolves.toBe('padelpass');
    expect(log).toHaveBeenCalledWith('Connected to PostgreSQL: padelpass');
  });

  it('explains what to check when the database cannot be reached', async () => {
    const cause = Object.assign(new Error('\nInvalid invocation:\n'), {
      code: 'ECONNREFUSED',
    });
    const client = { $queryRaw: vi.fn().mockRejectedValue(cause) };
    const log = vi.fn();

    const err = await connectToDb(client, log).catch((e) => e);
    expect(err.message).toBe(
      'Cannot connect to PostgreSQL: nothing answers on the host and port of ' +
        'DATABASE_URL (ECONNREFUSED). Check DATABASE_URL in backend/.env and ' +
        'that the database runs ("docker compose up -d").',
    );
    expect(err.cause).toBe(cause);
    expect(log).not.toHaveBeenCalled();
  });
});

describe('connectionErrorReason', () => {
  it('gives the message of PostgreSQL (wrong password, unknown database)', () => {
    const err = {
      code: 'P2010',
      message: 'Raw query failed',
      meta: {
        driverAdapterError: {
          cause: {
            originalCode: '28P01',
            originalMessage:
              'password authentication failed for user "padelpass"',
          },
        },
      },
    };
    expect(connectionErrorReason(err)).toBe(
      'password authentication failed for user "padelpass"',
    );
  });

  it('keeps the last line of any other error', () => {
    expect(connectionErrorReason(new Error('\nInvalid call:\n\nTimeout'))).toBe(
      'Timeout',
    );
  });
});
