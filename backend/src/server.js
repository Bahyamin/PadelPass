import app from './app.js';
import { config } from './config/index.js';
import { connectToDb } from './config/connection.js';
import { startRemindersJob } from './jobs/reminders.job.js';

// Without a secret, tokens could not be signed: refuse to start.
if (!config.jwtSecret) {
  throw new Error('JWT_SECRET is not set (see backend/.env.example)');
}

// The database is checked first: the server only listens once it is reachable.
async function start() {
  await connectToDb();
  app.listen(config.port, () => {
    console.log(`Backend listening on http://localhost:${config.port}`);
    // Scheduled jobs run with the server only, never in the tests (which use app.js).
    startRemindersJob();
  });
}

start().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
