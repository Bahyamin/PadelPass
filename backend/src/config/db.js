import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './index.js';
import { withMiddleware } from './prismaMiddleware.js';

// Data access layer (SDD 3.2): the single Prisma client shared by every module,
// with its middleware (emails in lowercase, slow queries logged).
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

export const prisma = withMiddleware(new PrismaClient({ adapter }), {
  slowQueryMs: config.slowQueryMs,
});
