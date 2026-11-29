import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { requireRole, STAFF } from '../../middlewares/requireRole.js';
import { paymentController } from './payment.controller.js';

const router = Router();

// Mark a booking as paid at the front desk (SDD 5.1, Staff access, FR-29).
// Mounted on /api/staff.
router.post(
  '/bookings/:id/payment',
  authenticate,
  requireRole(STAFF),
  paymentController.markAsPaid,
);

export default router;
