import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import {
  EQUIPMENT_MANAGER,
  requireRole,
} from '../../middlewares/requireRole.js';
import { historyController } from './history.controller.js';

const router = Router();

// Rental history (FR-23, SDD 5.1 "Manage items, history"): equipment managers
// and administrators. Mounted on /api/admin, before the admin router, which
// refuses every role but ADMIN.
const manager = [authenticate, requireRole(EQUIPMENT_MANAGER)];

router.get('/equipment-items/:id/history', manager, historyController.ofItem);
router.get('/players/:id/rentals', manager, historyController.ofPlayer);

export default router;
