import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import {
  EQUIPMENT_MANAGER,
  requireRole,
} from '../../middlewares/requireRole.js';
import { validate } from '../../middlewares/validate.js';
import { inventoryController } from './inventory.controller.js';
import {
  equipmentItemPatchSchema,
  equipmentItemSchema,
  equipmentTypePatchSchema,
  equipmentTypeSchema,
} from './inventory.schemas.js';

const router = Router();

// Equipment inventory (SDD 5.1, FR-26): equipment managers and
// administrators. Mounted on /api/admin, before the admin router, which
// refuses every role but ADMIN.
const manager = [authenticate, requireRole(EQUIPMENT_MANAGER)];

router.get('/equipment-types', manager, inventoryController.listTypes);
router.post(
  '/equipment-types',
  manager,
  validate(equipmentTypeSchema),
  inventoryController.createType,
);
router.patch(
  '/equipment-types/:id',
  manager,
  validate(equipmentTypePatchSchema),
  inventoryController.updateType,
);
router.post(
  '/equipment-items',
  manager,
  validate(equipmentItemSchema),
  inventoryController.addItem,
);
router.patch(
  '/equipment-items/:id',
  manager,
  validate(equipmentItemPatchSchema),
  inventoryController.changeItemStatus,
);

export default router;
