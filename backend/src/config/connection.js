import { prisma } from './db.js';

// The reason of a failed connection, in one line. With the pg driver adapter,
// Prisma gives the PostgreSQL message in meta.driverAdapterError.cause, or
// only a network code (ECONNREFUSED: nothing listens on the port).
export function connectionErrorReason(err) {
  const cause = err?.meta?.driverAdapterError?.cause;
  if (cause?.originalMessage) return cause.originalMessage;
  if (err?.code === 'ECONNREFUSED') {
    return 'nothing answers on the host and port of DATABASE_URL (ECONNREFUSED)';
  }
  const lines = String(err?.message ?? err)
    .trim()
    .split('\n');
  return lines[lines.length - 1];
}

// The server checks the database before it accepts any request (Lab 7): a
// wrong DATABASE_URL or a stopped Docker container stops it at once, with a
// clear message, instead of failing on the first request.
// Returns the name of the database it is connected to.
export async function connectToDb(client = prisma, log = console.log) {
  let rows;
  try {
    rows = await client.$queryRaw`SELECT current_database() AS name`;
  } catch (err) {
    throw new Error(
      `Cannot connect to PostgreSQL: ${connectionErrorReason(err)}. ` +
        'Check DATABASE_URL in backend/.env and that the database runs ' +
        '("docker compose up -d").',
      { cause: err },
    );
  }
  const { name } = rows[0];
  log(`Connected to PostgreSQL: ${name}`);
  return name;
}
