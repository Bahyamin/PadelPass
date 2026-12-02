import { config } from '../../config/index.js';
import { STAFF } from '../../middlewares/requireRole.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../utils/errors.js';
import {
  addDays,
  addMinutes,
  CLUB_TIME_ZONE,
  clubTime,
  clubToday,
  dayOfWeek,
} from '../../utils/time.js';
import { courtsRepository } from '../courts/courts.repository.js';
import { bookingEmailsService } from '../notifications/bookingEmails.service.js';
import {
  bookingsRepository,
  isOverlapError,
  isWriteConflict,
} from './bookings.repository.js';
import { checkEquipment, toBookingView } from './bookingEquipment.js';
import { bookingEquipmentRepository } from './bookingEquipment.repository.js';
import { computeCourtPrice, formatPrice } from './pricing.js';

const DEFAULT_BOOKING_WINDOW_DAYS = 14; // RULE-03
const DEFAULT_MAX_ACTIVE_BOOKINGS = 3; // RULE-04
const DEFAULT_CHANGE_DEADLINE_HOURS = 24; // RULE-06
const HOUR = 60 * 60 * 1000;
const SAVE_ATTEMPTS = 3;

// RULE-05, FR-11, AC-06: the slot is already taken on this court.
const slotUnavailable = () =>
  new ConflictError('SLOT_UNAVAILABLE', 'This court is already booked');

// Runs save(), the insert of a booking, and turns the refusals of the
// database into clear answers (409 instead of 500):
// - no_overlap: another request booked the slot between our check and our
//   insert -> SLOT_UNAVAILABLE;
// - deadlock / write conflict: PostgreSQL cancelled our insert because another
//   one was checking the same slot -> try again; the next attempt sees the
//   other booking (SLOT_UNAVAILABLE) or succeeds if it was rolled back.
// Also used by the bookings of the front desk (staffBookings.service.js).
export async function saveBooking(save) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await save();
    } catch (err) {
      if (isOverlapError(err)) throw slotUnavailable();
      if (isWriteConflict(err) && attempt < SAVE_ATTEMPTS) continue;
      throw err;
    }
  }
}

// "18:00", in the club time zone.
const clubClock = (instant) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: CLUB_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);

// RULE-04, FR-12, AC-07: the message lists the active bookings, e.g.
// "... active bookings: Court 1 on 2026-11-25 from 18:00 to 19:30; ...".
function limitReached(maxActive, active) {
  const list = active
    .map(
      (b) =>
        `${b.court.name} on ${clubToday(b.startTime)} ` +
        `from ${clubClock(b.startTime)} to ${clubClock(b.endTime)}`,
    )
    .join('; ');
  return new ConflictError(
    'LIMIT_REACHED',
    `You already have ${active.length} active bookings, the maximum is ` +
      `${maxActive}. Your active bookings: ${list}`,
  );
}

// Checks that a slot can be booked and computes its price. Used by the quote,
// the booking, the change of a booking and the bookings of the front desk
// (staffBookings.service.js), so the same rules apply to all.
// ignoredBookingId: the booking being moved, which does not block itself.
export async function checkSlot(
  { courtId, date, start, duration },
  now,
  ignoredBookingId,
) {
  const court = await bookingsRepository.findCourt(courtId);
  if (!court || !court.isActive) {
    throw new NotFoundError('This court does not exist', 'COURT_NOT_FOUND');
  }

  const end = addMinutes(start, duration);
  const startTime = clubTime(date, start);
  const endTime = clubTime(date, end);

  // RULE-03: from now up to the end of the booking window.
  if (startTime <= now) {
    throw new ValidationError('This slot is in the past', 'SLOT_IN_PAST');
  }
  const windowDays = Number(
    (await courtsRepository.findSetting('booking_window_days')) ??
      DEFAULT_BOOKING_WINDOW_DAYS,
  );
  if (date > addDays(clubToday(now), windowDays)) {
    throw new ValidationError(
      `Bookings can be made up to ${windowDays} days ahead`,
      'OUTSIDE_BOOKING_WINDOW',
    );
  }

  // RULE-02: the whole booking lies within the opening hours of the day.
  const hours = await courtsRepository.findOpeningHours(dayOfWeek(date));
  if (!hours) {
    throw new ValidationError(
      'The club is closed on this day',
      'OUTSIDE_OPENING_HOURS',
    );
  }
  if (start < hours.openTime || end > hours.closeTime) {
    throw new ValidationError(
      `The club is open from ${hours.openTime} to ${hours.closeTime} on this day`,
      'OUTSIDE_OPENING_HOURS',
    );
  }

  // RULE-05: a closed court cannot be booked.
  if (await bookingsRepository.findClosure(court.id, startTime, endTime)) {
    throw new ConflictError(
      'COURT_CLOSED',
      'This court is closed during this slot',
    );
  }

  // RULE-05: the slot is free on this court. This check gives the answer
  // early (also for the quote); the no_overlap constraint of the database
  // still decides when two requests arrive at the same time.
  if (
    await bookingsRepository.findOverlappingBooking(
      court.id,
      startTime,
      endTime,
      ignoredBookingId,
    )
  ) {
    throw slotUnavailable();
  }

  const priceCents = computeCourtPrice({
    dayOfWeek: dayOfWeek(date),
    start,
    duration,
    rules: await bookingsRepository.findPricingRules(dayOfWeek(date)),
  });
  if (priceCents === null) {
    throw new ValidationError(
      'No price is defined for this slot',
      'NO_PRICING_RULE',
    );
  }

  return {
    court,
    date,
    start,
    end,
    duration,
    startTime,
    endTime,
    price: formatPrice(priceCents),
  };
}

// The booking, if the user may change or cancel it: its player, or staff
// (SDD 5.1: Owner, Staff). Anyone else gets 404, like an unknown booking: the
// answer does not reveal the bookings of the other players (NFR-08).
async function findOwnBooking(user, bookingId) {
  const booking = Number.isInteger(bookingId)
    ? await bookingEquipmentRepository.findBooking(bookingId)
    : null;
  const allowed =
    booking && (booking.userId === user.id || STAFF.includes(user.role));
  if (!allowed) {
    throw new NotFoundError('This booking does not exist', 'BOOKING_NOT_FOUND');
  }
  return booking;
}

const notActive = () =>
  new ConflictError(
    'BOOKING_NOT_ACTIVE',
    'This booking is already cancelled or finished',
  );

// RULE-06, FR-15, UC-06: a player can change or cancel a booking up to
// 24 hours (setting of the admin) before its start; after that, only staff
// can, and the player is given the phone number of the club. Staff can
// change or cancel any booking at any time.
export async function changeDeadlineHours() {
  return Number(
    (await courtsRepository.findSetting('cancellation_deadline_hours')) ??
      DEFAULT_CHANGE_DEADLINE_HOURS,
  );
}

async function checkCanChange(user, booking, now) {
  if (booking.status !== 'CONFIRMED') throw notActive();
  if (STAFF.includes(user.role)) return;
  const hours = await changeDeadlineHours();
  if (now > new Date(booking.startTime - hours * HOUR)) {
    throw new ConflictError(
      'CHANGE_DEADLINE_PASSED',
      `A booking can be changed or cancelled online up to ${hours} hours ` +
        `before its start. Please call the club: ${config.clubPhone}`,
    );
  }
}

export const bookingsService = {
  // Price of a slot, shown to the player before confirming (FR-10).
  async quote(slot, now = new Date()) {
    const checked = await checkSlot(slot, now);
    return {
      courtId: checked.court.id,
      courtName: checked.court.name,
      date: checked.date,
      start: checked.start,
      end: checked.end,
      duration: checked.duration,
      price: checked.price,
    };
  },

  // Books a court for the logged-in player (FR-09, FR-13), with the equipment
  // asked (FR-18, FR-19). The prices are copied into the booking, so a later
  // change of the pricing rules or rental prices does not change them.
  async create(userId, { equipment = [], ...slot }, now = new Date()) {
    const checked = await checkSlot(slot, now);
    // RULE-04: the limit is a booking parameter of the admin (default 3).
    const maxActive = Number(
      (await courtsRepository.findSetting('max_active_bookings')) ??
        DEFAULT_MAX_ACTIVE_BOOKINGS,
    );
    const result = await saveBooking(() =>
      bookingsRepository.createWithinLimit(
        {
          userId,
          createdById: userId,
          courtId: checked.court.id,
          startTime: checked.startTime,
          endTime: checked.endTime,
          courtPrice: checked.price,
          status: 'CONFIRMED',
          paymentStatus: 'UNPAID',
        },
        maxActive,
        now,
        equipment,
        (stock) => checkEquipment(equipment, stock),
      ),
    );
    if (!result.booking) throw limitReached(maxActive, result.active);

    const { booking } = result;
    // FR-30: confirmation email, sent after the commit without waiting for it.
    bookingEmailsService.notify('CREATED', booking.id);
    // The booking with its equipment and the total price (FR-19).
    return toBookingView(booking);
  },

  // Moves a booking to another free slot (FR-15, UC-06, AC-08). The rules of
  // a new booking apply (RULE-01 to RULE-05: slot in the future, within the
  // booking window and the opening hours, court open and free), the court
  // price is computed again, and the reserved equipment must be available in
  // the new slot. The number of active bookings does not change (RULE-04).
  async change(user, bookingId, slot, now = new Date()) {
    const booking = await findOwnBooking(user, bookingId);
    await checkCanChange(user, booking, now);
    const checked = await checkSlot(slot, now, booking.id);
    if (
      checked.court.id === booking.courtId &&
      checked.startTime.getTime() === booking.startTime.getTime() &&
      checked.endTime.getTime() === booking.endTime.getTime()
    ) {
      throw new ValidationError(
        'This is already the slot of the booking',
        'SAME_SLOT',
      );
    }

    const moved = await saveBooking(() =>
      bookingsRepository.moveBooking(
        booking.id,
        {
          courtId: checked.court.id,
          startTime: checked.startTime,
          endTime: checked.endTime,
          courtPrice: checked.price,
        },
        user.id,
        (stock, keptPrices, wanted) =>
          checkEquipment(wanted, stock, keptPrices),
      ),
    );
    if (!moved) throw notActive();

    // FR-30: email with the new slot, sent after the commit without waiting.
    bookingEmailsService.notify('UPDATED', moved.id);
    return toBookingView(moved);
  },

  // Cancels a booking (FR-15, UC-06): its slot and its equipment are free
  // again at once. The booking is kept with the status CANCELLED.
  async cancel(user, bookingId, now = new Date()) {
    const booking = await findOwnBooking(user, bookingId);
    await checkCanChange(user, booking, now);

    const cancelled = await bookingsRepository.cancel(booking.id, user.id);
    if (!cancelled) throw notActive();

    // FR-30: cancellation email, sent after the commit without waiting.
    bookingEmailsService.notify('CANCELLED', cancelled.id);
    return toBookingView(cancelled);
  },
};
