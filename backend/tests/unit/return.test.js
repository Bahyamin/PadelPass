import { describe, it, expect } from 'vitest';
import { checkReturn } from '../../src/modules/rentals/return.js';

// Rentals of a booking: RKT-01 (damage fee 60.00) and BAL-01 (5.00) handed
// out, RKT-02 already returned.
const rental = (id, itemId, code, damageFee, returnedAt = null) => ({
  id,
  itemId,
  returnedAt,
  item: { code, type: { damageFee } },
});
const rentals = [
  rental(1, 11, 'RKT-01', '60.00'),
  rental(2, 12, 'BAL-01', '5.00'),
  rental(3, 13, 'RKT-02', '60.00', new Date()),
];

// FR-21, FR-22: OK -> AVAILABLE, damaged -> DAMAGED, missing -> LOST, and
// the damage fee of the type for damaged or missing items.
describe('checkReturn', () => {
  it('gives the new status of each item and the damage fees', () => {
    expect(
      checkReturn(
        [
          { rentalId: 1, condition: 'DAMAGED' },
          { rentalId: 2, condition: 'MISSING' },
        ],
        rentals,
      ),
    ).toEqual({
      lines: [
        {
          rentalId: 1,
          itemId: 11,
          condition: 'DAMAGED',
          itemStatus: 'DAMAGED',
          fee: '60.00',
        },
        {
          rentalId: 2,
          itemId: 12,
          condition: 'MISSING',
          itemStatus: 'LOST',
          fee: '5.00',
        },
      ],
      feesTotal: '65.00',
    });
  });

  it('charges nothing for an item returned OK, which is available again', () => {
    expect(checkReturn([{ rentalId: 1, condition: 'OK' }], rentals)).toEqual({
      lines: [
        {
          rentalId: 1,
          itemId: 11,
          condition: 'OK',
          itemStatus: 'AVAILABLE',
          fee: '0.00',
        },
      ],
      feesTotal: '0.00',
    });
  });

  it('refuses an item already returned or not handed out for the booking', () => {
    expect(() =>
      checkReturn([{ rentalId: 3, condition: 'OK' }], rentals),
    ).toThrow(expect.objectContaining({ code: 'ALREADY_RETURNED' }));
    expect(() =>
      checkReturn([{ rentalId: 99, condition: 'OK' }], rentals),
    ).toThrow(expect.objectContaining({ code: 'RENTAL_NOT_FOUND' }));
  });
});
