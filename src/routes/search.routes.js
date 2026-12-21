import { Router } from 'express';
import * as searchService from '../services/search.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get(
  '/workspaces',
  asyncHandler(async (req, res) => {
    const { items, total, page, limit } = await searchService.searchWorkspaces(req.query);
    return sendSuccess(res, {
      message: 'Search results retrieved.',
      data: { workspaces: items },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/suggestions',
  asyncHandler(async (req, res) => {
    const suggestions = await searchService.getSearchSuggestions(req.query.q);
    return sendSuccess(res, { message: 'Suggestions retrieved.', data: suggestions });
  })
);

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await searchService.listCategories();
    return sendSuccess(res, { message: 'Categories retrieved.', data: { categories } });
  })
);

export default router;
