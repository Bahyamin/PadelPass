import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { ADMIN, requireRole } from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import { staffAccountsController } from './staffAccounts.controller.js';
import {
  staffAccountPatchSchema,
  staffAccountSchema,
} from './staffAccounts.schemas.js';

const router = Router();

// Staff accounts, for administrators only (SDD 5.1, FR-06). Mounted on
// /api/admin.
router.use('/staff', authenticate, requireRole(ADMIN));

router.get('/staff', staffAccountsController.list);
router.post(
  '/staff',
  validate(staffAccountSchema),
  staffAccountsController.create,
);
router.patch(
  '/staff/:id',
  validate(staffAccountPatchSchema),
  staffAccountsController.update,
);

export default router;
