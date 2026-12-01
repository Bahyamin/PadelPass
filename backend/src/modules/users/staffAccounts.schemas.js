import { z } from 'zod';
import { registerSchema } from '../auth/auth.schemas.js';

// The roles of a staff account (FR-06, BR-02).
export const STAFF_ROLES = ['STAFF', 'EQUIPMENT_MANAGER', 'ADMIN'];

const role = z.enum(STAFF_ROLES, {
  error: 'role must be STAFF, EQUIPMENT_MANAGER or ADMIN',
});

// POST /api/admin/staff: the same fields and rules as a registration, with
// the role instead of the terms. The password is the first one; the
// employee can change it with "Forgot password".
export const staffAccountSchema = z.object({
  firstName: registerSchema.shape.firstName,
  lastName: registerSchema.shape.lastName,
  email: registerSchema.shape.email,
  phone: registerSchema.shape.phone,
  password: registerSchema.shape.password,
  role,
});

// PATCH /api/admin/staff/:id: a new role, or isActive false to deactivate
// the account (true to reactivate it).
export const staffAccountPatchSchema = z
  .object({
    role,
    isActive: z.boolean({ error: 'isActive must be true or false' }),
  })
  .partial()
  .refine((s) => Object.keys(s).length > 0, 'Nothing to change');
