import { describe, it, expect } from 'vitest';
import { amountDue } from '../../src/modules/bookings/payment.service.js';

// A booking as loaded from the database, with its equipment.
const booking = (extra = {}) => ({
  status: 'CONFIRMED',
  paymentStatus: 'UNPAID',
  courtPrice: '60.00',
  feesTotal: '45.00',
  equipment: [
    { typeId: 1, quantity: 2, unitPrice: '4.00', type: { name: 'Racket' } },
    { typeId: 2, quantity: 1, unitPrice: '5.00', type: { name: 'Balls' } },
  ],
  ...extra,
});

// FR-29: amount due = court price + rental prices + damage fees.
describe('amountDue', () => {
  it('adds the court price, the rental prices and the damage fees', () => {
    expect(amountDue(booking())).toBe('118.00'); // 60 + 2 × 4 + 5 + 45
    expect(amountDue(booking({ feesTotal: '0', equipment: [] }))).toBe('60.00');
  });

  it('refuses a cancelled booking', () => {
    expect(() => amountDue(booking({ status: 'CANCELLED' }))).toThrow(
      expect.objectContaining({ code: 'BOOKING_NOT_ACTIVE' }),
    );
  });

  it('refuses a booking already paid', () => {
    expect(() => amountDue(booking({ paymentStatus: 'PAID' }))).toThrow(
      expect.objectContaining({ code: 'ALREADY_PAID' }),
    );
  });
});
