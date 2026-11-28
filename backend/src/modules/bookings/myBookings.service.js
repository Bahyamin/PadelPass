import { config } from '../../config/index.js';
import { CLUB_TIME_ZONE, clubToday } from '../../utils/time.js';
import { changeDeadlineHours } from './bookings.service.js';
import { myBookingsRepository } from './myBookings.repository.js';
import { formatPrice } from './pricing.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const toCents = (price) => Math.round(Number(price) * 100);

// "18:00", in the club time zone.
const clubClock = (instant) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: CLUB_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);

// One booking as the player sees it (FR-14): date, time, court, duration,
// equipment, prices, status and payment status. Prices are strings with two
// decimals ("60.00"), like in the rest of the API.
// deadlineHours (RULE-06): until when the player can change or cancel it
// online (changeDeadline, club time) and whether it is still possible now.
function toView(booking, deadlineHours, now) {
  const deadline = new Date(booking.startTime - deadlineHours * HOUR);
  const equipmentCents = booking.equipment.reduce(
    (sum, e) => sum + e.quantity * toCents(e.unitPrice),
    0,
  );
  const totalCents =
    toCents(booking.courtPrice) + equipmentCents + toCents(booking.feesTotal);
  return {
    id: booking.id,
    date: clubToday(booking.startTime),
    start: clubClock(booking.startTime),
    end: clubClock(booking.endTime),
    duration: Math.round((booking.endTime - booking.startTime) / MINUTE),
    courtName: booking.court.name,
    equipment: booking.equipment.map((e) => ({
      name: e.type.name,
      quantity: e.quantity,
      unitPrice: formatPrice(toCents(e.unitPrice)),
    })),
    courtPrice: formatPrice(toCents(booking.courtPrice)),
    equipmentPrice: formatPrice(equipmentCents),
    feesTotal: formatPrice(toCents(booking.feesTotal)),
    totalPrice: formatPrice(totalCents),
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    changeDeadline: `${clubToday(deadline)}T${clubClock(deadline)}`,
    canChange: booking.status === 'CONFIRMED' && now <= deadline,
  };
}

export const myBookingsService = {
  // The bookings of the logged-in player, split in two lists: upcoming
  // (not finished yet, soonest first), then past (most recent first).
  // With the change deadline and the phone number of the club (UC-06 A1).
  async list(userId, now = new Date()) {
    const bookings = await myBookingsRepository.findByUser(userId);
    const hours = await changeDeadlineHours();
    const view = (b) => toView(b, hours, now);
    const upcoming = bookings.filter((b) => b.endTime > now);
    const past = bookings.filter((b) => b.endTime <= now).reverse();
    return {
      upcoming: upcoming.map(view),
      past: past.map(view),
      changeDeadlineHours: hours,
      clubPhone: config.clubPhone,
    };
  },
};
