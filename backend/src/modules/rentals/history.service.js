import { NotFoundError } from '../../utils/errors.js';
import { clubToday } from '../../utils/time.js';
import { clubClock } from '../bookings/bookingEquipment.js';
import { historyRepository } from './history.repository.js';

const INCIDENTS = ['DAMAGED', 'MISSING'];

// "2026-11-25T18:02", in club time.
const toLocal = (instant) =>
  instant ? `${clubToday(instant)}T${clubClock(instant)}` : null;

// One rental of the history: the item, the booking with its player or guest,
// the pick-up, the return with its condition, and the fee charged. It is an
// incident when the item came back damaged or not at all (FR-22).
function toHistoryLine(rental) {
  const { booking, item } = rental;
  return {
    id: rental.id,
    itemId: item.id,
    code: item.code,
    typeName: item.type.name,
    bookingId: booking.id,
    date: clubToday(booking.startTime),
    start: clubClock(booking.startTime),
    courtName: booking.court.name,
    playerId: booking.user?.id ?? null,
    player: booking.user
      ? `${booking.user.firstName} ${booking.user.lastName}`
      : booking.guestName,
    pickedUpAt: toLocal(rental.pickedUpAt),
    returnedAt: toLocal(rental.returnedAt),
    returnCondition: rental.returnCondition,
    incident: INCIDENTS.includes(rental.returnCondition),
    feeCharged: Number(rental.feeCharged).toFixed(2),
  };
}

// Rental history of each item and of each player (FR-23, BR-11).
export const historyService = {
  // GET /api/admin/equipment-items/:id/history
  async ofItem(itemId) {
    const item = Number.isInteger(itemId)
      ? await historyRepository.findItem(itemId)
      : null;
    if (!item) {
      throw new NotFoundError('This item does not exist', 'ITEM_NOT_FOUND');
    }
    const rentals = await historyRepository.findRentalsOfItem(item.id);
    return {
      item: {
        id: item.id,
        code: item.code,
        typeName: item.type.name,
      },
      rentals: rentals.map(toHistoryLine),
    };
  },

  // GET /api/admin/players/:id/rentals
  async ofPlayer(playerId) {
    const player = Number.isInteger(playerId)
      ? await historyRepository.findPlayer(playerId)
      : null;
    if (!player) {
      throw new NotFoundError('This player does not exist', 'PLAYER_NOT_FOUND');
    }
    const rentals = await historyRepository.findRentalsOfPlayer(player.id);
    return { player, rentals: rentals.map(toHistoryLine) };
  },
};
