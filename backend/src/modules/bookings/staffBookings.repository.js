import { prisma } from '../../config/db.js';
import { WITH_EQUIPMENT } from './bookingEquipment.repository.js';

const PLAYER_FIELDS = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
};

const contains = (term) => ({ contains: term, mode: 'insensitive' });

// Database queries of the bookings made by the front desk (FR-16). Only this
// layer talks to Prisma.
export const staffBookingsRepository = {
  // Active players matching every term, each term in the first name, last
  // name, email or phone. At most 10, by name.
  searchPlayers(terms) {
    return prisma.user.findMany({
      where: {
        role: 'PLAYER',
        isActive: true,
        AND: terms.map((term) => ({
          OR: [
            { firstName: contains(term) },
            { lastName: contains(term) },
            { email: contains(term) },
            { phone: contains(term) },
          ],
        })),
      },
      select: PLAYER_FIELDS,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 10,
    });
  },

  findUser(id) {
    return prisma.user.findUnique({ where: { id } });
  },

  // A booking of the front desk: no limit check (RULE-04 does not apply),
  // the no_overlap constraint of the database still refuses a taken slot.
  create(data) {
    return prisma.booking.create({
      data,
      include: { ...WITH_EQUIPMENT, user: { select: PLAYER_FIELDS } },
    });
  },
};
