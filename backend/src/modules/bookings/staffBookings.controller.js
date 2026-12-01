import { ValidationError } from '../../utils/errors.js';
import { playerSearchSchema } from './staffBookings.schemas.js';
import { staffBookingsService } from './staffBookings.service.js';

// HTTP layer: reads the request, calls the service, sends the response.
export const staffBookingsController = {
  // The search is read from the query string: ?search=ada
  async searchPlayers(req, res) {
    const result = playerSearchSchema.safeParse(req.query);
    if (!result.success) {
      throw new ValidationError(result.error.issues[0].message);
    }
    res.json(await staffBookingsService.searchPlayers(result.data.search));
  },

  async create(req, res) {
    res.status(201).json(await staffBookingsService.create(req.user, req.body));
  },
};
