import { Router } from 'express';
import * as ownerController from '../controllers/owner.controller.js';
import { ROLES } from '../constants/index.js';
import { authorize, requireAuth, requireVerifiedOwner } from '../middlewares/auth.js';
import { ownerDocumentUpload } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import {
  ownerDocIdParamSchema,
  ownerDocumentBodySchema,
  ownerOnboardingSchema,
  updateOwnerProfileSchema,
} from '../validators/owner.validator.js';
import { paginationQuerySchema } from '../validators/user.validator.js';

const router = Router();

router.use(requireAuth, authorize(ROLES.OWNER));

router.post('/onboarding', validate(ownerOnboardingSchema), ownerController.onboarding);
router.get('/profile', ownerController.getProfile);
router.patch('/profile', validate(updateOwnerProfileSchema), ownerController.updateProfile);
router.post(
  '/documents',
  ownerDocumentUpload.single('document'),
  validate(ownerDocumentBodySchema),
  ownerController.uploadDocument
);
router.delete('/documents/:docId', validate(ownerDocIdParamSchema), ownerController.deleteDocument);

router.get('/workspaces', validate(paginationQuerySchema), ownerController.getWorkspaces);
router.get('/dashboard', requireVerifiedOwner, ownerController.getDashboard);

export default router;
