import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole, STAFF } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import { staffBookingsController } from './staffBookings.controller.js';
import { staffBookingSchema } from './staffBookings.schemas.js';

const router = Router();

// Booking on behalf of a player (SDD 5.1, Staff access, FR-16). Mounted on
// /api.
router.get(
  '/users',
  authenticate,
  requireRole(STAFF),
  staffBookingsController.searchPlayers,
); // GET /api/users?search=
router.post(
  '/staff/bookings',
  authenticate,
  requireRole(STAFF),
  validate(staffBookingSchema),
  staffBookingsController.create,
);

export default router;
