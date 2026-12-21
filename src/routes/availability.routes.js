import { Router } from 'express';
import { requireAuth, requireVerifiedOwner } from '../middlewares/auth.js';
import * as availabilityService from '../services/availability.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get(
  '/:workspaceId',
  asyncHandler(async (req, res) => {
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const slots = await availabilityService.getWorkspaceAvailabilityForDate(
      req.params.workspaceId,
      date
    );
    return sendSuccess(res, {
      message: 'Live availability retrieved.',
      data: { workspaceId: req.params.workspaceId, date, slots },
    });
  })
);

router.post(
  '/:workspaceId/check',
  asyncHandler(async (req, res) => {
    const result = await availabilityService.checkAvailabilityAndQuote({
      workspaceId: req.params.workspaceId,
      ...req.body,
    });
    return sendSuccess(res, { message: 'Availability checked.', data: result });
  })
);

router.post(
  '/:workspaceId/block',
  requireAuth,
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const slots = await availabilityService.blockAvailabilitySlots(
      req.user,
      req.params.workspaceId,
      req.body
    );
    return sendSuccess(res, { message: 'Slots blocked successfully.', data: { slots } });
  })
);

router.delete(
  '/:workspaceId/block/:slotId',
  requireAuth,
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const slots = await availabilityService.unblockAvailabilitySlot(
      req.user,
      req.params.workspaceId,
      req.params.slotId
    );
    return sendSuccess(res, { message: 'Slot unblocked successfully.', data: { slots } });
  })
);

router.get(
  '/:workspaceId/occupancy',
  requireAuth,
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const data = await availabilityService.getWorkspaceOccupancy(
      req.user,
      req.params.workspaceId,
      { from: req.query.from, to: req.query.to }
    );
    return sendSuccess(res, { message: 'Occupancy metrics retrieved.', data });
  })
);

export default router;
