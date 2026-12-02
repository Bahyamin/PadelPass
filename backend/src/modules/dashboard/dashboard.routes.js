import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { ADMIN, requireRole } from '../../middlewares/requireRole.js';
import { dashboardController } from './dashboard.controller.js';

const router = Router();

// Dashboard of the administrator (SDD 5.1, FR-28). Mounted on /api/admin.
router.get(
  '/dashboard',
  authenticate,
  requireRole(ADMIN),
  dashboardController.get,
);

export default router;
