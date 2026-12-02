import { prisma } from '../../config/db.js';
import { STAFF_ROLES } from './staffAccounts.schemas.js';

const FIELDS = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
};

// Database queries of the staff accounts (FR-06). Only this layer talks to
// Prisma. The password hash is never read back.
export const staffAccountsRepository = {
  findAll() {
    return prisma.user.findMany({
      where: { role: { in: STAFF_ROLES } },
      select: FIELDS,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  },

  findById(id) {
    return prisma.user.findUnique({ where: { id }, select: FIELDS });
  },

  create(data) {
    return prisma.user.create({ data, select: FIELDS });
  },

  // The session version goes up: the open sessions of the account end, so
  // a deactivation applies at once and a new role at the next login.
  update(id, data) {
    return prisma.user.update({
      where: { id },
      data: { ...data, sessionVersion: { increment: 1 } },
      select: FIELDS,
    });
  },
};
