import * as workspaceService from '../services/workspace.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendCreated, sendSuccess } from '../utils/apiResponse.js';

export const listPublic = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
  const { items, total } = await workspaceService.listPublicWorkspaces({
    page,
    limit,
    city: req.query.city,
    workspaceType: req.query.workspaceType,
    categoryId: req.query.categoryId,
    sort: req.query.sort,
  });

  return sendSuccess(res, {
    message: 'Workspaces retrieved.',
    data: { workspaces: items },
    meta: buildPaginationMeta({ page, limit, total }),
  });
});

export const getDetail = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.getWorkspaceDetail(req.params.idOrSlug, req.user);
  return sendSuccess(res, { message: 'Workspace details retrieved.', data: { workspace } });
});

export const compare = asyncHandler(async (req, res) => {
  const workspaces = await workspaceService.compareWorkspaces(req.body.workspaceIds);
  return sendSuccess(res, { message: 'Comparison data retrieved.', data: { workspaces } });
});

export const create = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.createWorkspace(req.user, req.ownerProfile, req.body);
  return sendCreated(res, {
    message: 'Workspace created and submitted for admin verification.',
    data: { workspace },
  });
});

export const update = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.updateWorkspace(req.params.id, req.user, req.body);
  return sendSuccess(res, { message: 'Workspace updated.', data: { workspace } });
});

export const remove = asyncHandler(async (req, res) => {
  const result = await workspaceService.deleteWorkspace(req.params.id, req.user);
  return sendSuccess(res, { message: 'Workspace deleted.', data: result });
});

export const publish = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.setPublishStatus(
    req.params.id,
    req.user,
    req.body.isPublished
  );
  return sendSuccess(res, {
    message: workspace.isPublished ? 'Workspace published.' : 'Workspace unpublished.',
    data: { workspace },
  });
});

export const uploadImages = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.uploadWorkspaceImages(
    req.params.id,
    req.user,
    req.files
  );
  return sendSuccess(res, { message: 'Workspace images uploaded.', data: { workspace } });
});

export const deleteImage = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.deleteWorkspaceImage(
    req.params.id,
    req.params.imageId,
    req.user
  );
  return sendSuccess(res, { message: 'Image removed.', data: { workspace } });
});

export const setPrimaryImage = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.setPrimaryWorkspaceImage(
    req.params.id,
    req.params.imageId,
    req.user
  );
  return sendSuccess(res, { message: 'Primary image updated.', data: { workspace } });
});
