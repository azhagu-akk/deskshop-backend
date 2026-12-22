import mongoose from 'mongoose';
import { VERIFICATION_STATUS } from '../constants/index.js';
import {
  Availability,
  SpaceOwnerProfile,
  Workspace,
  WorkspaceCategory,
} from '../models/index.js';

const escapeRegex = (str = '') => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listCategories = async () =>
  WorkspaceCategory.find({ isActive: true }).sort({ name: 1 });

export const getSearchSuggestions = async (q = '') => {
  const term = q.trim();
  if (term.length < 2) return { cities: [], workspaces: [] };

  const regex = new RegExp(escapeRegex(term), 'i');
  const approvedOwners = await SpaceOwnerProfile.find({
    verificationStatus: VERIFICATION_STATUS.APPROVED,
  }).distinct('_id');

  const baseMatch = {
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
    isDeleted: false,
    ownerProfileId: { $in: approvedOwners },
  };

  const [cities, workspaces] = await Promise.all([
    Workspace.distinct('address.city', { ...baseMatch, 'address.city': regex }),
    Workspace.find({
      ...baseMatch,
      $or: [{ name: regex }, { 'address.city': regex }, { 'address.street': regex }],
    })
      .select('name slug address.city workspaceType')
      .limit(8),
  ]);

  return { cities: cities.slice(0, 6), workspaces };
};

export const searchWorkspaces = async (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 12));
  const skip = (page - 1) * limit;

  const approvedOwners = await SpaceOwnerProfile.find({
    verificationStatus: VERIFICATION_STATUS.APPROVED,
  }).distinct('_id');

  const match = {
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
    isDeleted: false,
    ownerProfileId: { $in: approvedOwners },
  };

  if (query.q && query.q.trim()) {
    const regex = new RegExp(escapeRegex(query.q.trim()), 'i');
    match.$or = [
      { name: regex },
      { description: regex },
      { 'address.city': regex },
      { 'address.street': regex },
    ];
  }

  if (query.city && query.city.trim()) {
    match['address.city'] = new RegExp(`^${escapeRegex(query.city.trim())}`, 'i');
  }

  if (query.workspaceType) {
    const types = String(query.workspaceType)
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (types.length === 1) match.workspaceType = types[0];
    else if (types.length > 1) match.workspaceType = { $in: types };
  }

  if (query.categoryId && mongoose.Types.ObjectId.isValid(query.categoryId)) {
    match.categoryId = new mongoose.Types.ObjectId(query.categoryId);
  }

  if (query.persons) {
    match.seatingCapacity = { $gte: Math.max(1, Number(query.persons)) };
  }

  if (query.minArea || query.maxArea) {
    match.totalAreaSqFt = {};
    if (query.minArea) match.totalAreaSqFt.$gte = Number(query.minArea);
    if (query.maxArea) match.totalAreaSqFt.$lte = Number(query.maxArea);
  }

  const priceField =
    query.priceUnit === 'daily'
      ? 'pricing.dailyRate'
      : query.priceUnit === 'monthly'
        ? 'pricing.monthlyRate'
        : 'pricing.hourlyRate';

  if (query.minPrice || query.maxPrice) {
    match[priceField] = {};
    if (query.minPrice !== undefined && query.minPrice !== '') {
      match[priceField].$gte = Number(query.minPrice);
    }
    if (query.maxPrice !== undefined && query.maxPrice !== '') {
      match[priceField].$lte = Number(query.maxPrice);
    }
  }

  if (query.minRating) {
    match['ratingSummary.average'] = { $gte: Number(query.minRating) };
  }

  if (query.amenities) {
    const rawAmenities = Array.isArray(query.amenities)
      ? query.amenities
      : String(query.amenities).split(',');
    const validIds = rawAmenities
      .map((id) => id.trim())
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    if (validIds.length > 0) {
      match.amenities = { $all: validIds };
    }
  }

  if (query.environment) {
    const tags = Array.isArray(query.environment)
      ? query.environment
      : String(query.environment).split(',');
    const cleaned = tags.map((t) => t.trim()).filter(Boolean);
    if (cleaned.length > 0) {
      match.environmentTags = { $in: cleaned };
    }
  }

  // Optional availability conflict check for date + time window + persons
  if (query.date && query.startTime && query.endTime) {
    const persons = Math.max(1, Number(query.persons) || 1);
    const unavailableSlots = await Availability.find({
      date: query.date,
      slotStart: { $lt: query.endTime },
      slotEnd: { $gt: query.startTime },
      $or: [
        { isBlocked: true },
        {
          $expr: {
            $lt: [{ $subtract: ['$totalSeats', { $add: ['$reservedSeats', '$blockedSeats'] }] }, persons],
          },
        },
      ],
    }).distinct('workspaceId');

    if (unavailableSlots.length > 0) {
      match._id = { $nin: unavailableSlots };
    }
  }

  const pipeline = [];

  if (query.lat && query.lng && !Number.isNaN(Number(query.lat)) && !Number.isNaN(Number(query.lng))) {
    const radiusKm = Math.min(200, Math.max(1, Number(query.radiusKm) || 25));
    pipeline.push({
      $geoNear: {
        near: { type: 'Point', coordinates: [Number(query.lng), Number(query.lat)] },
        distanceField: 'distanceMeters',
        maxDistance: radiusKm * 1000,
        spherical: true,
        query: match,
      },
    });
  } else {
    pipeline.push({ $match: match });
  }

  const sortStageMap = {
    newest: { createdAt: -1 },
    relevance: { createdAt: -1, popularityScore: -1, 'ratingSummary.average': -1 },
    price_asc: { [priceField]: 1, 'ratingSummary.average': -1 },
    price_desc: { [priceField]: -1, 'ratingSummary.average': -1 },
    rating_desc: { 'ratingSummary.average': -1, 'ratingSummary.count': -1 },
    distance: { distanceMeters: 1, 'ratingSummary.average': -1 },
  };
  pipeline.push({ $sort: sortStageMap[query.sort] || sortStageMap.newest });

  pipeline.push({
    $facet: {
      items: [
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'amenities',
            localField: 'amenities',
            foreignField: '_id',
            as: 'amenities',
          },
        },
        {
          $lookup: {
            from: 'workspacecategories',
            localField: 'categoryId',
            foreignField: '_id',
            as: 'categoryId',
          },
        },
        {
          $addFields: {
            categoryId: { $arrayElemAt: ['$categoryId', 0] },
            distanceKm: {
              $cond: [
                { $ifNull: ['$distanceMeters', false] },
                { $round: [{ $divide: ['$distanceMeters', 1000] }, 1] },
                null,
              ],
            },
          },
        },
      ],
      totalCount: [{ $count: 'count' }],
    },
  });

  const [result] = await Workspace.aggregate(pipeline);
  const items = result?.items || [];
  const total = result?.totalCount?.[0]?.count || 0;

  return { items, total, page, limit };
};
