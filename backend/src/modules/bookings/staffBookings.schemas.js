import { z } from 'zod';
import { registerSchema } from '../auth/auth.schemas.js';
import { slotSchema } from './bookings.schemas.js';

// GET /api/users?search=: a name, an email or a phone number (FR-16).
export const playerSearchSchema = z.object({
  search: z
    .string({ error: 'search is required' })
    .trim()
    .min(2, 'Type at least 2 characters to search a player')
    .max(50, 'search is too long'),
});

// POST /api/staff/bookings (FR-16, BR-08): the slot, and either a registered
// player (playerId) or a guest identified by name and phone number.
export const staffBookingSchema = slotSchema
  .extend({
    playerId: z
      .number({ error: 'playerId must be a positive integer' })
      .int('playerId must be a positive integer')
      .positive('playerId must be a positive integer')
      .optional(),
    guest: z
      .object({
        name: z
          .string({ error: 'Guest name is required' })
          .trim()
          .min(1, 'Guest name is required')
          .max(100, 'Guest name is too long'),
        phone: registerSchema.shape.phone,
      })
      .optional(),
  })
  .refine(
    (b) => (b.playerId === undefined) !== (b.guest === undefined),
    'Choose a registered player or enter a guest (name and phone)',
  );
