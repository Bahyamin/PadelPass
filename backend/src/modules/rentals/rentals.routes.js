import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole, STAFF } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import { rentalsController } from './rentals.controller.js';
import { pickUpSchema, returnSchema } from './rentals.schemas.js';

const router = Router();

// Equipment pick-up and return at the front desk (SDD 5.1, Staff access).
// Mounted on /api/staff.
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
router.post(
  '/bookings/:id/return',
  authenticate,
  requireRole(STAFF),
  validate(returnSchema),
  rentalsController.returnItems,
); // FR-21, FR-22

export default router;
