import { prisma } from '../../config/db.js';

// Database queries of the equipment inventory (FR-26). Only this layer talks
// to Prisma.
export const inventoryRepository = {
  // Every type, active or not, with all its items.
  findTypes() {
    return prisma.equipmentType.findMany({
      include: { items: { orderBy: { code: 'asc' } } },
      orderBy: { id: 'asc' },
    });
  },

  findType(id) {
    return prisma.equipmentType.findUnique({
      where: { id },
      include: { items: { orderBy: { code: 'asc' } } },
    });
  },

  createType(data) {
    return prisma.equipmentType.create({ data, include: { items: true } });
  },

  updateType(id, data) {
    return prisma.equipmentType.update({
      where: { id },
      data,
      include: { items: { orderBy: { code: 'asc' } } },
    });
  },

  findItem(id) {
    return prisma.equipmentItem.findUnique({ where: { id } });
  },

  // A new item is AVAILABLE (default of the schema).
  createItem(data) {
    return prisma.equipmentItem.create({ data });
  },

  // Changes the status only if the item is not rented: a pick-up between the
  // read and the update cannot be overwritten. Returns the number of rows.
  async updateItemStatus(id, status) {
    const { count } = await prisma.equipmentItem.updateMany({
      where: { id, status: { not: 'RENTED' } },
      data: { status },
    });
    return count;
  },
};
