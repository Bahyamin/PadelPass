import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { formatPrice } from '../bookings/pricing.js';

// What each condition does to the item (FR-21, FR-22, SDD 6.4): an item
// returned OK is AVAILABLE again; a damaged item becomes DAMAGED and a
// missing one LOST, and both are charged the damage fee of their type.
export const ITEM_STATUS_AFTER = {
  OK: 'AVAILABLE',
  DAMAGED: 'DAMAGED',
  MISSING: 'LOST',
};

const toCents = (price) => Math.round(Number(price) * 100);

// Checks the return of the items of a booking (FR-21, FR-22, UC-11) and
// gives what to save. Every rental must belong to the booking and not be
// returned yet.
// - returns: [{ rentalId, condition }] chosen by the front desk
// - rentals: the rentals of the booking, with their item and its type
// Returns { lines, feesTotal }: per rental, the new item status and the fee
// charged ("60.00", "0.00"), and the sum of the fees to add to the booking.
// Pure function: it only uses its arguments, so it is easy to unit test.
export function checkReturn(returns, rentals) {
  let totalCents = 0;
  const lines = returns.map(({ rentalId, condition }) => {
    const rental = rentals.find((r) => r.id === rentalId);
    if (!rental) {
      throw new NotFoundError(
        'This item was not handed out for this booking',
        'RENTAL_NOT_FOUND',
      );
    }
    if (rental.returnedAt) {
      throw new ConflictError(
        'ALREADY_RETURNED',
        `${rental.item.code} is already returned`,
      );
    }
    const feeCents =
      condition === 'OK' ? 0 : toCents(rental.item.type.damageFee);
    totalCents += feeCents;
    return {
      rentalId,
      itemId: rental.itemId,
      condition,
      itemStatus: ITEM_STATUS_AFTER[condition],
      fee: formatPrice(feeCents),
    };
  });
  return { lines, feesTotal: formatPrice(totalCents) };
}
