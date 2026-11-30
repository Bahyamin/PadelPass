import { prisma } from '../../config/db.js';

// Database queries of the notifications table (SDD 4.1). Only this layer
// talks to Prisma.
export const notificationsRepository = {
  // One line per email: SENT with its date, or FAILED with the error.
  create(data) {
    return prisma.notification.create({ data });
  },
};
