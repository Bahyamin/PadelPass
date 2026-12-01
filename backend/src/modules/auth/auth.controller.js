import { config } from '../../config/index.js';
import { authService } from './auth.service.js';
import { passwordResetService } from './passwordReset.service.js';
import { verificationService } from './verification.service.js';

// httpOnly: JavaScript in the page cannot read the token (XSS protection).
// sameSite strict: the browser does not send it from other sites (CSRF).
// Also used to clear the cookie when a player deletes their account.
export const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: config.isProduction,
  path: '/',
};

// HTTP layer: reads the request, calls the service, sends the response.
export const authController = {
  async register(req, res) {
    const user = await authService.register(req.body);
    res.status(201).json(user);
  },

  async login(req, res) {
    const { user, token } = await authService.login(req.body);
    res.cookie(config.authCookieName, token, {
      ...cookieOptions,
      maxAge: config.jwtExpiresInSeconds * 1000,
    });
    res.json(user);
  },

  async verifyEmail(req, res) {
    await verificationService.verify(req.body.token);
    res.json({ message: 'Your email address is verified, you can log in' });
  },

  // Always the same answer, whether the email has an account or not.
  async resendVerification(req, res) {
    await verificationService.resend(req.body.email);
    res.status(202).json({
      message:
        'If an account with this email is waiting for verification, a new link has been sent',
    });
  },

  // Always the same answer, whether the email has an account or not (FR-04).
  async forgotPassword(req, res) {
    await passwordResetService.requestReset(req.body.email);
    res.status(202).json({
      message:
        'If an account exists with this email, a link to reset the password has been sent. It is valid for 1 hour.',
    });
  },

  // The old sessions end with the reset; this browser is logged out too.
  async resetPassword(req, res) {
    await passwordResetService.reset(req.body.token, req.body.password);
    res.clearCookie(config.authCookieName, cookieOptions);
    res.json({ message: 'Your password has been changed, you can log in' });
  },

  logout(req, res) {
    res.clearCookie(config.authCookieName, cookieOptions);
    res.status(204).end();
  },
};
