import { z } from 'zod';

// POST /api/staff/bookings/:id/pickup: the codes of the items handed out
// (FR-20), e.g. { "codes": ["RKT-01", "BAL-03"] }. Codes are trimmed and put
// in upper case, so "rkt-01 " is RKT-01.
export const pickUpSchema = z.object({
  codes: z
    .array(
      z
        .string({ error: 'Each code must be a text' })
        .trim()
        .toUpperCase()
        .min(1, 'An item code is empty'),
      { error: 'codes must be a list of item codes' },
    )
    .min(1, 'Choose at least one item')
    .max(30, 'At most 30 items at once')
    .refine(
      (codes) => new Set(codes).size === codes.length,
      'Each item can be chosen only once',
    ),
});
