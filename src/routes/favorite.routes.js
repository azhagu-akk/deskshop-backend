import { Router } from 'express';
import { ROLES } from '../constants/index.js';
import { authorize, requireAuth } from '../middlewares/auth.js';
import { Favorite, Workspace } from '../models/index.js';
import { notFound } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendSuccess } from '../utils/apiResponse.js';

const router = Router();
router.use(requireAuth, authorize(ROLES.USER));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const filter = { userId: req.user._id };

    const [items, total] = await Promise.all([
      Favorite.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'workspaceId',
          select: 'name slug address workspaceType seatingCapacity totalAreaSqFt pricing images ratingSummary',
        }),
      Favorite.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Favorites retrieved.',
      data: { favorites: items.filter((f) => f.workspaceId) },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/ids',
  asyncHandler(async (req, res) => {
    const ids = await Favorite.find({ userId: req.user._id }).distinct('workspaceId');
    return sendSuccess(res, { message: 'Favorite IDs retrieved.', data: { ids } });
  })
);

router.post(
  '/:workspaceId',
  asyncHandler(async (req, res) => {
    const exists = await Workspace.exists({ _id: req.params.workspaceId, isDeleted: false });
    if (!exists) throw notFound('Workspace not found.');

    const favorite = await Favorite.findOneAndUpdate(
      { userId: req.user._id, workspaceId: req.params.workspaceId },
      { $setOnInsert: { userId: req.user._id, workspaceId: req.params.workspaceId } },
      { upsert: true, new: true }
    );
    return sendSuccess(res, { message: 'Added to favorites.', data: { favorite } });
  })
);

router.delete(
  '/:workspaceId',
  asyncHandler(async (req, res) => {
    await Favorite.deleteOne({ userId: req.user._id, workspaceId: req.params.workspaceId });
    return sendSuccess(res, { message: 'Removed from favorites.', data: { removed: true } });
  })
);

export default router;
