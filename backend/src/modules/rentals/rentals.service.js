import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { clubToday } from '../../utils/time.js';
import { bookingDetailsService } from '../bookings/bookingDetails.service.js';
import { clubClock, toBookingView } from '../bookings/bookingEquipment.js';
import { checkPickUp, pickUpState } from './pickup.js';
import { rentalsRepository } from './rentals.repository.js';
import { checkReturn } from './return.js';

// "2026-11-25T18:02", in club time.
const toLocal = (instant) => `${clubToday(instant)}T${clubClock(instant)}`;

const notActive = () =>
  new ConflictError(
    'BOOKING_NOT_ACTIVE',
    'The equipment of a cancelled or finished booking cannot be handed out',
  );

async function findBookingOr404(bookingId) {
  const booking = Number.isInteger(bookingId)
    ? await rentalsRepository.findBooking(bookingId)
    : null;
  if (!booking) {
    throw new NotFoundError('This booking does not exist', 'BOOKING_NOT_FOUND');
  }
  return booking;
}

// The pick-up page of a booking: the booking, and for each reserved type the
// quantity reserved, handed out and remaining, with every item of the type
// and its status (only AVAILABLE items can be chosen).
async function toPickUpView(booking) {
  const state = pickUpState(booking.equipment, booking.rentals);
  const items = await rentalsRepository.findItemsOfTypes(
    state.map((s) => s.typeId),
  );
  return {
    booking: {
      ...toBookingView(booking),
      player: booking.user
        ? `${booking.user.firstName} ${booking.user.lastName}`
        : booking.guestName,
    },
    types: state.map((type) => ({
      ...type,
      items: items
        .filter((i) => i.typeId === type.typeId)
        .map(({ id, code, status }) => ({ id, code, status })),
    })),
    handedOut: booking.rentals.map((rental) => ({
      id: rental.id,
      code: rental.item.code,
      typeName: rental.item.type.name,
      pickedUpAt: toLocal(rental.pickedUpAt),
    })),
  };
}

// Equipment pick-up and return at the front desk (FR-20 to FR-22, BR-10,
// UC-10, UC-11).
export const rentalsService = {
  // GET /api/staff/bookings/:id/pickup
  async get(bookingId) {
    return toPickUpView(await findBookingOr404(bookingId));
  },

  // POST /api/staff/bookings/:id/pickup: the items handed out, by code. Each
  // one gets the status RENTED and a rental with the pick-up time (now).
  async pickUp(bookingId, codes, now = new Date()) {
    const booking = await findBookingOr404(bookingId);
    if (booking.status !== 'CONFIRMED') throw notActive();

    const updated = await rentalsRepository.pickUp(
      booking.id,
      codes,
      now,
      (current, items) =>
        checkPickUp(
          codes,
          items,
          pickUpState(current.equipment, current.rentals),
        ),
    );
    if (!updated) throw notActive();
    return toPickUpView(updated);
  },

  // POST /api/staff/bookings/:id/return: the condition of each item returned
  // (FR-21, FR-22, UC-11). OK items are AVAILABLE again; damaged or missing
  // items become DAMAGED or LOST and their damage fee is added to the
  // booking, so it is charged to its player. Returns the booking details,
  // with the return of each item and the new fees and total.
  async returnItems(user, bookingId, items, now = new Date()) {
    const done =
      Number.isInteger(bookingId) &&
      (await rentalsRepository.returnItems(bookingId, now, (rentals) =>
        checkReturn(items, rentals),
      ));
    if (!done) {
      throw new NotFoundError(
        'This booking does not exist',
        'BOOKING_NOT_FOUND',
      );
    }
    return bookingDetailsService.get(user, bookingId);
  },
};
