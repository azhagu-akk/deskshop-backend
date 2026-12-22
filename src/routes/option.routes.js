import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import { authorize, optionalAuth, requireAuth } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import * as optionService from '../services/workspaceOption.service.js';
import { sendCreated, sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createWorkspaceOptionSchema,
  toggleWorkspaceOptionSchema,
  updateWorkspaceOptionSchema,
} from '../validators/workspace.validator.js';

const router = Router();

router.get(
  '/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const activeOnly = req.query.activeOnly !== 'false';
    const options = await optionService.listOptions({
      user: req.user,
      kind: req.query.kind,
      activeOnly,
    });
    return sendSuccess(res, {
      message: 'Workspace options retrieved.',
      data: {
        options,
        workspaceTypes: options.filter((o) => o.kind === 'workspace_type'),
        environmentTags: options.filter((o) => o.kind === 'environment_tag'),
        documentTypes: options.filter((o) => o.kind === 'document_type'),
      },
    });
  })
);

router.post(
  '/',
  requireAuth,
  authorize(ROLES.ADMIN),
  validate(createWorkspaceOptionSchema),
  asyncHandler(async (req, res) => {
    const option = await optionService.createOption({
      user: req.user,
      ...req.body,
    });
    return sendCreated(res, {
      message:
        option.kind === 'workspace_type'
          ? 'Workspace type created.'
          : option.kind === 'document_type'
            ? 'Verification document type created.'
            : 'Environment tag created.',
      data: { option },
    });
  })
);

router.patch(
  '/:id',
  requireAuth,
  authorize(ROLES.ADMIN),
  validate(updateWorkspaceOptionSchema),
  asyncHandler(async (req, res) => {
    const option = await optionService.updateOption({
      id: req.params.id,
      user: req.user,
      label: req.body.label,
    });
    return sendSuccess(res, {
      message: 'Option updated.',
      data: { option },
    });
  })
);

router.patch(
  '/:id/toggle',
  requireAuth,
  authorize(ROLES.ADMIN),
  validate(toggleWorkspaceOptionSchema),
  asyncHandler(async (req, res) => {
    const option = await optionService.toggleOption({
      id: req.params.id,
      user: req.user,
      isActive: req.body.isActive,
    });
    return sendSuccess(res, {
      message: `${option.label} ${option.isActive ? 'activated' : 'deactivated'}.`,
      data: { option },
    });
  })
);

export default router;
