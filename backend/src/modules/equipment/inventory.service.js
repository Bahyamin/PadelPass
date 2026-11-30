import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { inventoryRepository } from './inventory.repository.js';

const toItem = ({ id, typeId, code, status }) => ({ id, typeId, code, status });

// A type with its prices ("4.00", like the rest of the API) and its items.
const toType = (type) => ({
  id: type.id,
  name: type.name,
  category: type.category,
  rentalPrice: Number(type.rentalPrice).toFixed(2),
  damageFee: Number(type.damageFee).toFixed(2),
  isActive: type.isActive,
  items: (type.items ?? []).map(toItem),
});

// P2002 = unique constraint violation (equipment_types.name or
// equipment_items.code): the answer is a clear 409 instead of a 500.
async function unique(save, error) {
  try {
    return await save();
  } catch (err) {
    if (err.code === 'P2002') throw error();
    throw err;
  }
}

const nameTaken = () =>
  new ConflictError(
    'EQUIPMENT_TYPE_NAME_TAKEN',
    'An equipment type already has this name',
  );

async function findTypeOr404(id) {
  const type = Number.isInteger(id)
    ? await inventoryRepository.findType(id)
    : null;
  if (!type) {
    throw new NotFoundError(
      'This equipment type does not exist',
      'EQUIPMENT_TYPE_NOT_FOUND',
    );
  }
  return type;
}

// Equipment inventory of the equipment manager (FR-26, UC-13, AC-18). An item
// counts in the stock of its type while it is AVAILABLE or RENTED (SDD 6.2):
// adding an item increases the available quantity of its type, and
// MAINTENANCE, DAMAGED or LOST takes it out of the stock.
export const inventoryService = {
  async listTypes() {
    return (await inventoryRepository.findTypes()).map(toType);
  },

  async createType(data) {
    return toType(
      await unique(() => inventoryRepository.createType(data), nameTaken),
    );
  },

  async updateType(id, data) {
    await findTypeOr404(id);
    return toType(
      await unique(() => inventoryRepository.updateType(id, data), nameTaken),
    );
  },

  async addItem({ typeId, code }) {
    await findTypeOr404(typeId);
    const item = await unique(
      () => inventoryRepository.createItem({ typeId, code }),
      () =>
        new ConflictError(
          'ITEM_CODE_TAKEN',
          `An item already has the code ${code}`,
        ),
    );
    return toItem(item);
  },

  // A rented item cannot be changed here: it comes back at the return, with
  // its condition (FR-21).
  async changeItemStatus(id, status) {
    const item = Number.isInteger(id)
      ? await inventoryRepository.findItem(id)
      : null;
    if (!item) {
      throw new NotFoundError('This item does not exist', 'ITEM_NOT_FOUND');
    }
    const changed = await inventoryRepository.updateItemStatus(id, status);
    if (!changed) {
      throw new ConflictError(
        'ITEM_RENTED',
        `${item.code} is rented: its status changes when it is returned`,
      );
    }
    return toItem({ ...item, status });
  },
};
