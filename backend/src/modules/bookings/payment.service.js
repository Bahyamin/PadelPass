import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { bookingDetailsService } from './bookingDetails.service.js';
import { bookingPrices } from './bookingEquipment.js';
import { paymentRepository } from './payment.repository.js';

// The amount due of a booking that can be marked as paid (FR-29): court price
// + rental prices + damage fees, the total of bookingPrices. A cancelled
// booking or a booking already paid is refused.
// Pure function: it only uses its argument, so it is easy to unit test.
export function amountDue(booking) {
  if (booking.status === 'CANCELLED') {
    throw new ConflictError(
      'BOOKING_NOT_ACTIVE',
      'A cancelled booking cannot be marked as paid',
    );
  }
  if (booking.paymentStatus === 'PAID') {
    throw new ConflictError('ALREADY_PAID', 'This booking is already paid');
  }
  return bookingPrices(booking).totalPrice;
}

const notFound = () =>
  new NotFoundError('This booking does not exist', 'BOOKING_NOT_FOUND');

export const paymentService = {
  // POST /api/staff/bookings/:id/payment: the payment status becomes PAID,
  // and an audit line records who did it, when, and the amount (FR-29).
  // Returns the details of the booking, with its payment.
  async markAsPaid(user, bookingId) {
    if (!Number.isInteger(bookingId)) throw notFound();
    const booking = await paymentRepository.markAsPaid(
      bookingId,
      user.id,
      amountDue,
    );
    if (!booking) throw notFound();
    return bookingDetailsService.get(user, bookingId);
  },
};
