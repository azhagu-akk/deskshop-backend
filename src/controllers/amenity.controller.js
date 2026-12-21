import * as amenityService from '../services/amenity.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendCreated, sendSuccess } from '../utils/apiResponse.js';

export const list = asyncHandler(async (req, res) => {
  const activeOnly = req.query.activeOnly !== 'false';
  const amenities = await amenityService.listAmenities({
    activeOnly,
    category: req.query.category,
  });
  return sendSuccess(res, { message: 'Amenities retrieved.', data: { amenities } });
});

export const create = asyncHandler(async (req, res) => {
  const amenity = await amenityService.createAmenity(req.body);
  return sendCreated(res, { message: 'Amenity created.', data: { amenity } });
});

export const update = asyncHandler(async (req, res) => {
  const amenity = await amenityService.updateAmenity(req.params.id, req.body);
  return sendSuccess(res, { message: 'Amenity updated.', data: { amenity } });
});

export const toggle = asyncHandler(async (req, res) => {
  const amenity = await amenityService.toggleAmenity(req.params.id, req.body.isActive);
  return sendSuccess(res, {
    message: `Amenity ${amenity.isActive ? 'activated' : 'deactivated'}.`,
    data: { amenity },
  });
});
