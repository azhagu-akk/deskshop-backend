import { Router } from 'express';
import * as workspaceController from '../controllers/workspace.controller.js';
import { ROLES } from '../constants/index.js';
import {
  authorize,
  optionalAuth,
  requireAuth,
  requireVerifiedOwner,
} from '../middlewares/auth.js';
import { workspaceImagesUpload } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import {
  compareWorkspacesSchema,
  createWorkspaceSchema,
  publishWorkspaceSchema,
  updateWorkspaceSchema,
} from '../validators/workspace.validator.js';

const router = Router();

router.get('/', workspaceController.listPublic);
router.post('/compare', validate(compareWorkspacesSchema), workspaceController.compare);
router.get('/:idOrSlug', optionalAuth, workspaceController.getDetail);

router.post(
  '/',
  requireAuth,
  requireVerifiedOwner,
  validate(createWorkspaceSchema),
  workspaceController.create
);
router.patch(
  '/:id',
  requireAuth,
  requireVerifiedOwner,
  validate(updateWorkspaceSchema),
  workspaceController.update
);
router.delete(
  '/:id',
  requireAuth,
  authorize(ROLES.OWNER, ROLES.ADMIN),
  workspaceController.remove
);
router.patch(
  '/:id/publish',
  requireAuth,
  requireVerifiedOwner,
  validate(publishWorkspaceSchema),
  workspaceController.publish
);
router.post(
  '/:id/images',
  requireAuth,
  requireVerifiedOwner,
  workspaceImagesUpload.array('images', 10),
  workspaceController.uploadImages
);
router.delete(
  '/:id/images/:imageId',
  requireAuth,
  requireVerifiedOwner,
  workspaceController.deleteImage
);
router.patch(
  '/:id/images/:imageId/primary',
  requireAuth,
  requireVerifiedOwner,
  workspaceController.setPrimaryImage
);

export default router;
