import bcrypt from 'bcryptjs';
import {
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../../utils/errors.js';
import { toPublicUser } from '../auth/auth.service.js';
import { toBookingView } from '../bookings/bookingEquipment.js';
import { usersRepository } from './users.repository.js';

// The profile of the logged-in user: the public user and the phone (FR-05).
const toProfile = (user) => ({ ...toPublicUser(user), phone: user.phone });

async function findActiveUser(userId) {
  const user = await usersRepository.findById(userId);
  if (!user || !user.isActive) throw new UnauthorizedError();
  return user;
}

export const usersService = {
  // The logged-in user (FR-05). A deleted or deactivated account loses access
  // even if its token is still valid.
  async getMe(userId) {
    return toProfile(await findActiveUser(userId));
  },

  // Changes the first name, last name or phone of the logged-in user (FR-05).
  // Only these fields are copied: the email and the role never change here.
  async updateMe(userId, { firstName, lastName, phone }) {
    await findActiveUser(userId);
    const user = await usersRepository.update(userId, {
      firstName,
      lastName,
      phone,
    });
    return toProfile(user);
  },

  // My data, as a JSON file (FR-05, NFR-10): my profile, the date I accepted
  // the terms, and all my bookings with their equipment and prices.
  async exportMe(userId, now = new Date()) {
    const user = await findActiveUser(userId);
    const bookings = await usersRepository.findBookings(userId);
    return {
      exportedAt: now.toISOString(),
      profile: {
        ...toProfile(user),
        consentAt: user.consentAt,
        createdAt: user.createdAt,
      },
      bookings: bookings.map(toBookingView),
    };
  },

  // Deletes my account (FR-05, NFR-10, AC-15), after checking my password:
  // my personal data is anonymised, my past bookings stay for the statistics
  // without personal data. Staff accounts are managed by an administrator.
  async deleteMe(userId, password, now = new Date()) {
    const user = await findActiveUser(userId);
    if (user.role !== 'PLAYER') {
      throw new ForbiddenError(
        'Staff accounts are managed by an administrator',
        'STAFF_ACCOUNT',
      );
    }
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      throw new ValidationError(
        'The password is not correct',
        'WRONG_PASSWORD',
        'password',
      );
    }
    await usersRepository.anonymise(user, now);
  },
};
