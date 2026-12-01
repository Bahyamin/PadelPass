import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import { usersController } from './users.controller.js';
import { deleteAccountSchema, profileSchema } from './users.schemas.js';

const router = Router();

// GET /api/users/me - the logged-in user (SDD 5.1, access: Player)
router.get('/me', authenticate, usersController.getMe);

// PATCH /api/users/me - change my first name, last name or phone (FR-05)
router.patch(
  '/me',
  authenticate,
  validate(profileSchema),
  usersController.updateMe,
);

// GET /api/users/me/export - download my profile and my bookings as a JSON
// file (FR-05, NFR-10)
router.get('/me/export', authenticate, usersController.exportMe);

// DELETE /api/users/me - delete my account, after confirming with my
// password: my personal data is anonymised and I am logged out (FR-05,
// NFR-10, AC-15)
router.delete(
  '/me',
  authenticate,
  validate(deleteAccountSchema),
  usersController.deleteMe,
);

export default router;
