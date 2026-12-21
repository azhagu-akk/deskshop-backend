import { Router } from 'express';
import { optionalAuth, requireAuth } from '../middlewares/auth.js';
import * as matchingService from '../services/matching.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.post(
  '/match',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const result = await matchingService.getRecommendations(req.body || {});
    return sendSuccess(res, {
      message: 'Rule-based workspace recommendations calculated.',
      data: result,
    });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const prefs = req.user.preferences || {};
    const result = await matchingService.getRecommendations({
      teamSize: prefs.teamSize || 1,
      requiredAreaSqFt: prefs.minAreaSqFt || 0,
      maxBudget: prefs.maxBudget || 0,
      preferredCity: prefs.preferredCity || '',
      workspaceType: prefs.preferredWorkspaceTypes?.[0] || '',
      expectedEnvironment: prefs.expectedEnvironment || [],
    });
    return sendSuccess(res, {
      message: 'Personalized recommendations calculated from your saved preferences.',
      data: result,
    });
  })
);

export default router;
