import { describe, it, expect } from 'vitest';
import { checkPickUp, pickUpState } from '../../src/modules/rentals/pickup.js';

const racket = { id: 1, name: 'Racket' };
const balls = { id: 2, name: 'Balls' };

// The booking reserved 2 rackets and 1 tube of balls; 1 racket is already out.
const equipment = [
  { typeId: racket.id, quantity: 2, type: { name: 'Racket' } },
  { typeId: balls.id, quantity: 1, type: { name: 'Balls' } },
];
const rentals = [{ item: { typeId: racket.id } }];

const item = (id, code, type, status = 'AVAILABLE') => ({
  id,
  code,
  typeId: type.id,
  status,
  type: { name: type.name },
});

const items = [
  item(10, 'RKT-01', racket),
  item(11, 'RKT-02', racket),
  item(12, 'RKT-03', racket, 'RENTED'),
  item(20, 'BAL-01', balls),
  item(30, 'SHO-01', { id: 3, name: 'Shoes' }),
];

describe('pickUpState', () => {
  it('gives the quantity reserved, handed out and remaining of each type', () => {
    expect(pickUpState(equipment, rentals)).toEqual([
      { typeId: 1, name: 'Racket', reserved: 2, handedOut: 1, remaining: 1 },
      { typeId: 2, name: 'Balls', reserved: 1, handedOut: 0, remaining: 1 },
    ]);
  });
});

describe('checkPickUp', () => {
  const state = pickUpState(equipment, rentals);

  it('returns the ids of available items of the reserved types', () => {
    expect(checkPickUp(['RKT-01', 'BAL-01'], items, state)).toEqual([10, 20]);
  });

  it('refuses an item that is not AVAILABLE, or unknown', () => {
    expect(() => checkPickUp(['RKT-03'], items, state)).toThrow(
      'RKT-03 cannot be handed out: its status is RENTED',
    );
    expect(() => checkPickUp(['XYZ-99'], items, state)).toThrow(
      'No item has the code XYZ-99',
    );
  });

  it('refuses a type that is not reserved, or more items than reserved', () => {
    expect(() => checkPickUp(['SHO-01'], items, state)).toThrow(
      'This booking has no Shoes reserved (SHO-01)',
    );
    expect(() => checkPickUp(['RKT-01', 'RKT-02'], items, state)).toThrow(
      'This booking reserved 2 × Racket and 1 already handed out: ' +
        'at most 1 more, you chose 2',
    );
  });
});
