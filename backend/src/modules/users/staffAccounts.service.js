import bcrypt from 'bcryptjs';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { staffAccountsRepository } from './staffAccounts.repository.js';

// bcrypt cost from the SDD, section 8, like the registration.
const BCRYPT_COST = 12;

// Staff accounts managed by the administrator (FR-06, BR-02, UC-16): front
// desk (STAFF), equipment manager or administrator. A deactivated account
// cannot log in (the login refuses inactive accounts).
export const staffAccountsService = {
  // Name, email, phone, role and status of every staff account.
  async list() {
    return staffAccountsRepository.findAll();
  },

  // The account is verified at once: the administrator creates it, there is
  // no email link to click.
  async create({ password, ...data }) {
    try {
      return await staffAccountsRepository.create({
        ...data,
        passwordHash: await bcrypt.hash(password, BCRYPT_COST),
        isVerified: true,
      });
    } catch (err) {
      // P2002 = unique constraint violation, here on users.email.
      if (err.code === 'P2002') {
        throw new ConflictError(
          'EMAIL_ALREADY_USED',
          'An account already exists with this email',
        );
      }
      throw err;
    }
  },

  // Changes the role of an account or deactivates it. Players are not staff
  // accounts (404). Administrators cannot change their own account, so the
  // club always keeps an administrator who can log in.
  async update(admin, id, { role, isActive }) {
    const account = Number.isInteger(id)
      ? await staffAccountsRepository.findById(id)
      : null;
    if (!account || account.role === 'PLAYER') {
      throw new NotFoundError(
        'This staff account does not exist',
        'STAFF_NOT_FOUND',
      );
    }
    if (account.id === admin.id) {
      throw new ConflictError(
        'OWN_ACCOUNT',
        'You cannot change the role of your own account or deactivate it',
      );
    }
    return staffAccountsRepository.update(id, { role, isActive });
  },
};
