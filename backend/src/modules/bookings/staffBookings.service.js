import { NotFoundError } from '../../utils/errors.js';
import { bookingEmailsService } from '../notifications/bookingEmails.service.js';
import { checkSlot, saveBooking } from './bookings.service.js';
import { toBookingView } from './bookingEquipment.js';
import { staffBookingsRepository } from './staffBookings.repository.js';

// Bookings made by the front desk for a player who calls or comes to the
// club (FR-16, BR-08, UC-08, AC-16).
export const staffBookingsService = {
  // GET /api/users?search=: players by name, email or phone. Each word must
  // match one of them, so "ada love" finds Ada Lovelace.
  async searchPlayers(search) {
    return staffBookingsRepository.searchPlayers(search.split(/\s+/));
  },

  // POST /api/staff/bookings: the same rules as a booking of the player
  // (checkSlot: slot in the future, in the booking window and the opening
  // hours, court open and free; saveBooking: no_overlap of the database),
  // except the limit of active bookings (RULE-04), which does not apply to
  // staff. The booking records who created it (created_by).
  async create(staff, { playerId, guest, ...slot }, now = new Date()) {
    if (playerId !== undefined) {
      const player = await staffBookingsRepository.findUser(playerId);
      if (!player || player.role !== 'PLAYER' || !player.isActive) {
        throw new NotFoundError(
          'This player does not exist',
          'PLAYER_NOT_FOUND',
        );
      }
    }
    const checked = await checkSlot(slot, now);

    const booking = await saveBooking(() =>
      staffBookingsRepository.create({
        userId: playerId ?? null,
        guestName: guest?.name ?? null,
        guestPhone: guest?.phone ?? null,
        createdById: staff.id,
        courtId: checked.court.id,
        startTime: checked.startTime,
        endTime: checked.endTime,
        courtPrice: checked.price,
        status: 'CONFIRMED',
        paymentStatus: 'UNPAID',
      }),
    );

    // FR-30: a registered player gets the confirmation email; a guest has
    // no account, so no email.
    if (booking.userId) bookingEmailsService.notify('CREATED', booking.id);
    return {
      ...toBookingView(booking),
      player: booking.user,
      guest: booking.user
        ? null
        : { name: booking.guestName, phone: booking.guestPhone },
      createdById: booking.createdById,
    };
  },
};
