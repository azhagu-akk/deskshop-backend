import { Router } from 'express';
import * as amenityController from '../controllers/amenity.controller.js';
import { ROLES } from '../constants/index.js';
import { authorize, requireAuth } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  amenitySchema,
  toggleAmenitySchema,
  updateAmenitySchema,
} from '../validators/workspace.validator.js';

const router = Router();

router.get('/', amenityController.list);

router.post(
  '/',
  requireAuth,
  authorize(ROLES.ADMIN),
  validate(amenitySchema),
  amenityController.create
);
router.patch(
  '/:id',
  requireAuth,
  authorize(ROLES.ADMIN),
  validate(updateAmenitySchema),
  amenityController.update
);
router.patch(
  '/:id/toggle',
  requireAuth,
  authorize(ROLES.ADMIN),
  validate(toggleAmenitySchema),
  amenityController.toggle
);

export default router;
