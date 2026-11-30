// Prisma middleware (Lab 7): the equivalent of the pre and post hooks of a
// Mongoose schema. Prisma calls them "query extensions": a function that
// receives every query of a model before it runs (it can change its
// arguments) and gets its result after (it can measure or log it).

// Emails are compared without case or spaces: "Ada@Example.com " and
// "ada@example.com" are the same account.
export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : email;
}

// Normalizes the email of a data object or of a where condition
// ({ email: 'x' } or { email: { equals: 'x' } }), and of the AND/OR/NOT
// conditions inside a where. Returns a new object; the input is not changed.
function normalizeEmailField(object) {
  if (!object || typeof object !== 'object') return object;
  if (Array.isArray(object)) return object.map(normalizeEmailField);
  const copy = { ...object };
  if (typeof copy.email === 'string') {
    copy.email = normalizeEmail(copy.email);
  } else if (copy.email && typeof copy.email.equals === 'string') {
    copy.email = { ...copy.email, equals: normalizeEmail(copy.email.equals) };
  }
  for (const key of ['AND', 'OR', 'NOT']) {
    if (copy[key]) copy[key] = normalizeEmailField(copy[key]);
  }
  return copy;
}

// "pre" hook of every query on a model with an email (User, LoginAttempt):
// the email of data, where, create and update is normalized before the query
// runs. So whatever code writes or looks up a user (API, seed, a future admin
// page), the database only holds lowercase emails, and the unique index on
// users.email also refuses "ADA@example.com" when "ada@example.com" exists.
export function normalizeEmailArgs(args = {}) {
  const copy = { ...args };
  for (const key of ['data', 'where', 'create', 'update']) {
    if (copy[key]) copy[key] = normalizeEmailField(copy[key]);
  }
  return copy;
}

// "pre" + "post" hook of every query of every model: measures the time of the
// query and logs the slow ones, e.g. "[slow query] Booking.findMany took 640 ms".
// now and log can be replaced in the tests.
export function logSlowQueries({
  thresholdMs,
  log = console.warn,
  now = () => performance.now(),
}) {
  return async ({ model, operation, args, query }) => {
    const start = now();
    try {
      return await query(args);
    } finally {
      const ms = now() - start;
      if (ms >= thresholdMs) {
        log(`[slow query] ${model}.${operation} took ${Math.round(ms)} ms`);
      }
    }
  };
}

// Adds both middlewares to a Prisma client. The email one runs first, so the
// time measured includes the query only.
export function withMiddleware(client, { slowQueryMs, log }) {
  const normalize = ({ args, query }) => query(normalizeEmailArgs(args));
  return client
    .$extends({
      name: 'normalizeEmails',
      query: {
        user: { $allOperations: normalize },
        loginAttempt: { $allOperations: normalize },
      },
    })
    .$extends({
      name: 'logSlowQueries',
      query: {
        $allModels: {
          $allOperations: logSlowQueries({ thresholdMs: slowQueryMs, log }),
        },
      },
    });
}
