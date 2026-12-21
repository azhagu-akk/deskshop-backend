import * as ownerService from '../services/owner.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendSuccess } from '../utils/apiResponse.js';

export const onboarding = asyncHandler(async (req, res) => {
  const ownerProfile = await ownerService.upsertOwnerOnboarding(req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Business profile saved. Verification status is pending admin review.',
    data: { ownerProfile },
  });
});

export const getProfile = asyncHandler(async (req, res) => {
  const ownerProfile = await ownerService.getOwnerProfile(req.user._id);
  return sendSuccess(res, {
    message: 'Owner profile retrieved.',
    data: { ownerProfile },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const ownerProfile = await ownerService.updateOwnerProfile(req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Business profile updated.',
    data: { ownerProfile },
  });
});

export const uploadDocument = asyncHandler(async (req, res) => {
  const ownerProfile = await ownerService.uploadOwnerDocument(
    req.user._id,
    req.body.docType,
    req.file
  );
  return sendSuccess(res, {
    message: 'Verification document uploaded.',
    data: { ownerProfile },
  });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  const ownerProfile = await ownerService.deleteOwnerDocument(req.user._id, req.params.docId);
  return sendSuccess(res, {
    message: 'Verification document removed.',
    data: { ownerProfile },
  });
});

export const getDashboard = asyncHandler(async (req, res) => {
  const data = await ownerService.getOwnerDashboardSummary(req.user._id);
  return sendSuccess(res, {
    message: 'Owner dashboard retrieved.',
    data,
  });
});

export const getWorkspaces = asyncHandler(async (req, res) => {
  const { items, total, page, limit } = await ownerService.getOwnerWorkspaces(
    req.user._id,
    req.query
  );
  return sendSuccess(res, {
    message: 'Owner workspaces retrieved.',
    data: { workspaces: items },
    meta: buildPaginationMeta({ page, limit, total }),
  });
});
