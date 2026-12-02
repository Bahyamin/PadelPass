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

// POST /api/staff/bookings/:id/return: the condition of each item returned
// (FR-21), e.g. { "items": [{ "rentalId": 3, "condition": "DAMAGED" }] }.
export const returnSchema = z.object({
  items: z
    .array(
      z.object({
        rentalId: z
          .number({ error: 'rentalId is required' })
          .int('rentalId must be a positive integer')
          .positive('rentalId must be a positive integer'),
        condition: z.enum(['OK', 'DAMAGED', 'MISSING'], {
          error: 'condition must be OK, DAMAGED or MISSING',
        }),
      }),
      { error: 'items must be a list of { rentalId, condition }' },
    )
    .min(1, 'Choose the condition of at least one item')
    .max(30, 'At most 30 items at once')
    .refine(
      (items) => new Set(items.map((i) => i.rentalId)).size === items.length,
      'Each item can be returned only once',
    ),
});
