import { z } from 'zod';

const price = (label) =>
  z
    .number({ error: `${label} is required` })
    .min(0, `${label} cannot be negative`)
    .max(1000, `${label} is too high`)
    .multipleOf(0.01, `${label} has at most 2 decimals`);

const text = (label, max) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} is too long`);

// An equipment type (FR-26): name, category, rental price and damage fee.
const typeFields = {
  name: text('name', 50),
  category: text('category', 30),
  rentalPrice: price('rentalPrice'),
  damageFee: price('damageFee'),
};

// POST /api/admin/equipment-types
export const equipmentTypeSchema = z.object(typeFields);

// PATCH /api/admin/equipment-types/:id: any of the fields.
export const equipmentTypePatchSchema = z
  .object(typeFields)
  .partial()
  .refine((t) => Object.keys(t).length > 0, 'Nothing to change');

// POST /api/admin/equipment-items: a new item of a type, with its code
// (trimmed and in upper case, so "rkt-09 " is RKT-09).
export const equipmentItemSchema = z.object({
  typeId: z
    .number({ error: 'typeId is required' })
    .int('typeId must be a positive integer')
    .positive('typeId must be a positive integer'),
  code: text('code', 20).toUpperCase(),
});

// PATCH /api/admin/equipment-items/:id: the new status. RENTED is not in the
// list: an item is rented at the pick-up and comes back at the return.
export const ITEM_STATUSES = ['AVAILABLE', 'MAINTENANCE', 'DAMAGED', 'LOST'];
export const equipmentItemPatchSchema = z.object({
  status: z.enum(ITEM_STATUSES, {
    error: `status must be one of ${ITEM_STATUSES.join(', ')}`,
  }),
});
