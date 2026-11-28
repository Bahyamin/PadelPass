import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { authController } from './auth.controller.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from './auth.schemas.js';

const router = Router();

// Public routes (SDD 5.1)
router.post('/register', validate(registerSchema), authController.register); // FR-01
router.post(
  '/verify-email',
  validate(verifyEmailSchema),
  authController.verifyEmail,
); // FR-02
router.post(
  '/resend-verification',
  validate(resendVerificationSchema),
  authController.resendVerification,
); // FR-02
router.post('/login', validate(loginSchema), authController.login); // FR-03
router.post(
  '/forgot-password',
  validate(forgotPasswordSchema),
  authController.forgotPassword,
); // FR-04
router.post(
  '/reset-password',
  validate(resetPasswordSchema),
  authController.resetPassword,
); // FR-04
// Logout only clears the cookie, so it also works with an expired session.
router.post('/logout', authController.logout); // FR-03

export default router;
