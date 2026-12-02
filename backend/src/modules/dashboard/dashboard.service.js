import { ValidationError } from '../../utils/errors.js';
import { addDays, clubTime, clubToday, isValidDay } from '../../utils/time.js';
import { buildDashboard } from './dashboard.js';
import { dashboardRepository } from './dashboard.repository.js';

const DEFAULT_DAYS = 30;
const MAX_DAYS = 366;

export const dashboardService = {
  // The indicators of a period (FR-28, UC-17), both days included. By default
  // the last 30 days, today included.
  async get({ from, to }, now = new Date()) {
    const lastDay = to ?? clubToday(now);
    if (!isValidDay(lastDay)) {
      throw new ValidationError('to must be a valid day (YYYY-MM-DD)');
    }
    const firstDay = from ?? addDays(lastDay, 1 - DEFAULT_DAYS);
    if (!isValidDay(firstDay)) {
      throw new ValidationError('from must be a valid day (YYYY-MM-DD)');
    }
    if (firstDay > lastDay) {
      throw new ValidationError('from must not be after to', 'INVALID_PERIOD');
    }
    if (addDays(firstDay, MAX_DAYS) <= lastDay) {
      throw new ValidationError(
        `The period cannot be longer than ${MAX_DAYS} days`,
        'INVALID_PERIOD',
      );
    }

    const start = clubTime(firstDay, '00:00');
    const end = clubTime(addDays(lastDay, 1), '00:00');
    const [
      openingHours,
      pricingRules,
      courts,
      bookings,
      closures,
      rentals,
      incidents,
    ] = await Promise.all([
      dashboardRepository.findOpeningHours(),
      dashboardRepository.findPricingRules(),
      dashboardRepository.findCourts(start, end),
      dashboardRepository.findBookings(start, end),
      dashboardRepository.findClosures(start, end),
      dashboardRepository.countRentals(start, end),
      dashboardRepository.countIncidents(start, end),
    ]);
    return buildDashboard({
      from: firstDay,
      to: lastDay,
      openingHours,
      pricingRules,
      courts,
      bookings,
      closures,
      rentals,
      incidents,
    });
  },
};
