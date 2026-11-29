import { ConflictError, NotFoundError } from '../../utils/errors.js';

// What a booking can still receive, per reserved type (FR-20): the quantity
// reserved, the items already handed out and what remains.
// - equipment: the booking_equipment rows, with the name of each type
// - rentals: the rentals of the booking, with the type of their item
export function pickUpState(equipment, rentals) {
  return equipment.map((e) => {
    const handedOut = rentals.filter((r) => r.item.typeId === e.typeId).length;
    return {
      typeId: e.typeId,
      name: e.type.name,
      reserved: e.quantity,
      handedOut,
      remaining: Math.max(0, e.quantity - handedOut),
    };
  });
}

// Checks the items handed out for a booking (FR-20, BR-10, UC-10) and returns
// their ids. Every code must be a known item, AVAILABLE (not rented, damaged,
// in maintenance or lost), of a type reserved by the booking, and no more
// items of a type than what remains of its reserved quantity.
// - codes: the codes chosen by the front desk, each once
// - items: the items found for these codes, with the name of their type
// - state: the result of pickUpState for the booking
// Pure function: it only uses its arguments, so it is easy to unit test.
export function checkPickUp(codes, items, state) {
  const chosen = codes.map((code) => {
    const item = items.find((i) => i.code === code);
    if (!item) {
      throw new NotFoundError(`No item has the code ${code}`, 'ITEM_NOT_FOUND');
    }
    if (item.status !== 'AVAILABLE') {
      throw new ConflictError(
        'ITEM_NOT_AVAILABLE',
        `${code} cannot be handed out: its status is ${item.status}`,
      );
    }
    if (!state.some((s) => s.typeId === item.typeId)) {
      throw new ConflictError(
        'ITEM_NOT_RESERVED',
        `This booking has no ${item.type.name} reserved (${code})`,
      );
    }
    return item;
  });

  for (const type of state) {
    const count = chosen.filter((i) => i.typeId === type.typeId).length;
    if (count > type.remaining) {
      throw new ConflictError(
        'TOO_MANY_ITEMS',
        `This booking reserved ${type.reserved} × ${type.name} and ` +
          `${type.handedOut} already handed out: at most ${type.remaining} ` +
          `more, you chose ${count}`,
      );
    }
  }
  return chosen.map((i) => i.id);
}
