import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { usersRepository } from '../modules/users/users.repository.js';
import { UnauthorizedError } from '../utils/errors.js';

const SESSION_EXPIRED = 'Your session has expired, please log in again';

// Protects a route: reads the JWT from the httpOnly cookie and puts
// { id, role } in req.user. Without a valid token: 401 UNAUTHORIZED.
// The token must also carry the current session version of the user: a
// password reset increases it, so every session opened before ends (FR-04).
export async function authenticate(req, res, next) {
  const token = req.cookies?.[config.authCookieName];
  if (!token) return next(new UnauthorizedError());

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(new UnauthorizedError(SESSION_EXPIRED));
  }

  try {
    const user = await usersRepository.findById(Number(payload.sub));
    if (!user || (payload.sv ?? 0) !== user.sessionVersion) {
      return next(new UnauthorizedError(SESSION_EXPIRED));
    }
    req.user = { id: user.id, role: payload.role };
    next();
  } catch (err) {
    next(err);
  }
}
