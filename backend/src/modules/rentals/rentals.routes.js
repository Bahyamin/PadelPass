import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole, STAFF } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import { rentalsController } from './rentals.controller.js';
import { pickUpSchema } from './rentals.schemas.js';

const router = Router();

// Equipment pick-up at the front desk (SDD 5.1, Staff access). Mounted on
// /api/staff.
router.get(
  '/bookings/:id/pickup',
  authenticate,
  requireRole(STAFF),
  rentalsController.getPickUp,
);
router.post(
  '/bookings/:id/pickup',
  authenticate,
  requireRole(STAFF),
  validate(pickUpSchema),
  rentalsController.pickUp,
); // FR-20

export default router;
