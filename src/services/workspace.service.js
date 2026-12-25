import mongoose from 'mongoose';
import { ROLES, VERIFICATION_STATUS } from '../constants/index.js';
import {
  Amenity,
  SpaceOwnerProfile,
  Workspace,
  WorkspaceCategory,
} from '../models/index.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';
import { deleteFromCloudinary, uploadBufferToCloudinary } from '../utils/cloudinaryUpload.js';
import { uniqueSlug } from '../utils/slug.js';
import { notifyAllAdmins } from './notification.service.js';

const isObjectId = (value) => mongoose.Types.ObjectId.isValid(value) && /^[a-f0-9]{24}$/i.test(value);

const getApprovedOwnerProfileIds = async () => {
  const approved = await SpaceOwnerProfile.find({
    verificationStatus: VERIFICATION_STATUS.APPROVED,
  }).distinct('_id');
  return approved;
};

export const listPublicWorkspaces = async ({
  page = 1,
  limit = 12,
  city,
  workspaceType,
  categoryId,
  sort = 'newest',
}) => {
  const approvedOwners = await getApprovedOwnerProfileIds();
  const filter = {
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
    isDeleted: false,
    ownerProfileId: { $in: approvedOwners },
  };

  if (city) filter['address.city'] = new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
  if (workspaceType) filter.workspaceType = workspaceType;
  if (categoryId && isObjectId(categoryId)) filter.categoryId = categoryId;

  const sortMap = {
    newest: { createdAt: -1 },
    relevance: { createdAt: -1, popularityScore: -1, 'ratingSummary.average': -1 },
    price_asc: { 'pricing.hourlyRate': 1, 'pricing.dailyRate': 1 },
    price_desc: { 'pricing.hourlyRate': -1, 'pricing.dailyRate': -1 },
    rating_desc: { 'ratingSummary.average': -1, 'ratingSummary.count': -1 },
  };

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Workspace.find(filter)
      .sort(sortMap[sort] || sortMap.newest)
      .skip(skip)
      .limit(limit)
      .populate('categoryId', 'name slug icon')
      .populate('amenities', 'name slug icon category')
      .populate('ownerProfileId', 'businessName verificationStatus'),
    Workspace.countDocuments(filter),
  ]);

  return { items, total, page, limit };
};

export const getWorkspaceDetail = async (idOrSlug, requester = null) => {
  const query = isObjectId(idOrSlug)
    ? { _id: idOrSlug, isDeleted: false }
    : { slug: idOrSlug.toLowerCase(), isDeleted: false };

  const workspace = await Workspace.findOne(query)
    .populate('categoryId', 'name slug icon')
    .populate('amenities', 'name slug icon category')
    .populate('ownerProfileId', 'businessName businessEmail businessPhone description verificationStatus');

  if (!workspace) throw notFound('Workspace not found.');

  const isOwner = requester && workspace.ownerId.toString() === requester._id.toString();
  const isAdmin = requester && requester.role === ROLES.ADMIN;

  if (!isOwner && !isAdmin) {
    if (
      workspace.verificationStatus !== VERIFICATION_STATUS.APPROVED ||
      !workspace.isPublished ||
      workspace.ownerProfileId?.verificationStatus !== VERIFICATION_STATUS.APPROVED
    ) {
      throw notFound('Workspace is not currently available.');
    }
  }

  return workspace;
};

export const compareWorkspaces = async (workspaceIds) => {
  const approvedOwners = await getApprovedOwnerProfileIds();
  const workspaces = await Workspace.find({
    _id: { $in: workspaceIds },
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
    isDeleted: false,
    ownerProfileId: { $in: approvedOwners },
  })
    .populate('categoryId', 'name slug')
    .populate('amenities', 'name icon category');

  if (workspaces.length < 2) {
    throw badRequest('At least 2 approved, published workspaces are required for comparison.');
  }

  return workspaces;
};

export const createWorkspace = async (ownerUser, ownerProfile, payload) => {
  if (payload.categoryId) {
    const category = await WorkspaceCategory.findOne({ _id: payload.categoryId, isActive: true });
    if (!category) throw badRequest('Selected workspace category is invalid or inactive.');
  }

  const uniqueAmenityIds = [...new Set((payload.amenities || []).map(String))];
  if (uniqueAmenityIds.length) {
    const validAmenities = await Amenity.countDocuments({
      _id: { $in: uniqueAmenityIds },
      isActive: true,
    });
    if (validAmenities !== uniqueAmenityIds.length) {
      throw badRequest('One or more selected amenities are invalid or inactive.');
    }
  }

  const coordinates =
    payload.longitude !== undefined && payload.latitude !== undefined
      ? [payload.longitude, payload.latitude]
      : [0, 0];

  const workspace = await Workspace.create({
    ownerId: ownerUser._id,
    ownerProfileId: ownerProfile._id,
    name: payload.name,
    slug: uniqueSlug(payload.name),
    description: payload.description,
    categoryId: payload.categoryId || null,
    workspaceType: payload.workspaceType,
    environmentTags: payload.environmentTags || [],
    address: payload.address,
    location: {
      address: payload.address.street,
      locality: payload.address.landmark || payload.address.city,
      city: payload.address.city,
      state: payload.address.state,
      country: payload.address.country || 'India',
      postalCode: payload.address.postalCode || '',
      coordinates: { type: 'Point', coordinates },
    },
    totalAreaSqFt: payload.totalAreaSqFt,
    seatingCapacity: payload.seatingCapacity,
    pricing: payload.pricing,
    amenities: uniqueAmenityIds,
    ...(payload.operatingHours ? { operatingHours: payload.operatingHours } : {}),
    slotDurationMinutes: Number(payload.slotDurationMinutes) || 60,
    bookingPolicy: payload.bookingPolicy || { instantBook: false },
    verificationStatus: VERIFICATION_STATUS.PENDING,
    isPublished: false,
  });

  await notifyAllAdmins({
    type: 'workspace_verification',
    title: 'New Workspace Pending Review',
    message: `"${workspace.name}" in ${workspace.address.city} was submitted for approval.`,
    entityType: 'workspace',
    entityId: workspace._id,
    dedupeKey: `workspace_pending:${workspace._id}`,
  });

  return workspace.populate(['categoryId', 'amenities']);
};

export const updateWorkspace = async (id, ownerUser, updates) => {
  const workspace = await Workspace.findOne({ _id: id, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');

  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only edit your own workspace listings.');
  }

  if (updates.categoryId) {
    const cat = await WorkspaceCategory.findOne({ _id: updates.categoryId, isActive: true });
    if (!cat) throw badRequest('Invalid or inactive category.');
    workspace.categoryId = updates.categoryId;
  }

  if (updates.amenities) {
    const uniqueAmenityIds = [...new Set(updates.amenities.map(String))];
    const existingIds = new Set((workspace.amenities || []).map((amenityId) => amenityId.toString()));
    const addedIds = uniqueAmenityIds.filter((amenityId) => !existingIds.has(amenityId));

    // Only newly added amenities must be active; keep already-attached ones editable
    if (addedIds.length > 0) {
      const validAddedCount = await Amenity.countDocuments({
        _id: { $in: addedIds },
        isActive: true,
      });
      if (validAddedCount !== addedIds.length) {
        throw badRequest('One or more newly selected amenities are invalid or inactive.');
      }
    }

    const validExistingIds = await Amenity.find({
      _id: { $in: uniqueAmenityIds },
    }).distinct('_id');
    workspace.amenities = validExistingIds;
  }

  const directFields = [
    'name',
    'description',
    'workspaceType',
    'environmentTags',
    'totalAreaSqFt',
    'seatingCapacity',
    'operatingHours',
    'availabilityStatus',
  ];
  for (const field of directFields) {
    if (updates[field] !== undefined) workspace[field] = updates[field];
  }

  if (updates.address) {
    workspace.address = { ...workspace.address.toObject(), ...updates.address };
    workspace.location.address = workspace.address.street;
    workspace.location.locality = workspace.address.landmark || workspace.address.city;
    workspace.location.city = workspace.address.city;
    workspace.location.state = workspace.address.state;
    workspace.location.country = workspace.address.country || 'India';
    workspace.location.postalCode = workspace.address.postalCode || '';
  }
  if (updates.pricing) {
    workspace.pricing = { ...workspace.pricing.toObject(), ...updates.pricing };
  }
  if (updates.bookingPolicy) {
    workspace.bookingPolicy = {
      ...workspace.bookingPolicy.toObject(),
      ...updates.bookingPolicy,
    };
  }
  if (updates.longitude !== undefined && updates.latitude !== undefined) {
    workspace.location.coordinates = { type: 'Point', coordinates: [updates.longitude, updates.latitude] };
  }

  await workspace.save();
  return workspace.populate(['categoryId', 'amenities']);
};

export const deleteWorkspace = async (id, requester) => {
  const workspace = await Workspace.findOne({ _id: id, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');

  const isOwner = workspace.ownerId.toString() === requester._id.toString();
  if (!isOwner && requester.role !== ROLES.ADMIN) {
    throw forbidden('You do not have permission to delete this workspace.');
  }

  workspace.isDeleted = true;
  workspace.isPublished = false;
  await workspace.save();
  return { deleted: true, id: workspace._id };
};

export const setPublishStatus = async (id, ownerUser, isPublished) => {
  const workspace = await Workspace.findOne({ _id: id, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');
  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only publish or unpublish your own workspaces.');
  }

  if (isPublished && workspace.verificationStatus !== VERIFICATION_STATUS.APPROVED) {
    throw forbidden(
      'Only admin-approved workspace listings can be published publicly.',
      'WORKSPACE_NOT_APPROVED'
    );
  }

  workspace.isPublished = isPublished;
  await workspace.save();
  return workspace;
};

export const uploadWorkspaceImages = async (id, ownerUser, files = []) => {
  if (!files.length) throw badRequest('Attach at least one image under field "images".');

  const workspace = await Workspace.findOne({ _id: id, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');
  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only manage images for your own workspaces.');
  }

  if (workspace.images.length + files.length > 15) {
    throw badRequest('A workspace can have at most 15 images.');
  }

  const uploaded = [];
  for (const file of files) {
    const result = await uploadBufferToCloudinary(file.buffer, {
      folder: `coworking/workspaces/${workspace._id}`,
      resourceType: 'image',
      transformation: [{ width: 1600, height: 1000, crop: 'limit', quality: 'auto' }],
    });
    uploaded.push({
      url: result.url,
      publicId: result.publicId,
      isPrimary: workspace.images.length === 0 && uploaded.length === 0,
      order: workspace.images.length + uploaded.length,
    });
  }

  workspace.images.push(...uploaded);
  await workspace.save();
  return workspace;
};

export const deleteWorkspaceImage = async (id, imageId, ownerUser) => {
  const workspace = await Workspace.findOne({ _id: id, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');
  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only manage images for your own workspaces.');
  }

  const image = workspace.images.id(imageId);
  if (!image) throw notFound('Image not found.');

  await deleteFromCloudinary(image.publicId, { resourceType: 'image' });
  const wasPrimary = image.isPrimary;
  image.deleteOne();

  if (wasPrimary && workspace.images.length > 0) {
    workspace.images[0].isPrimary = true;
  }

  await workspace.save();
  return workspace;
};

export const setPrimaryWorkspaceImage = async (id, imageId, ownerUser) => {
  const workspace = await Workspace.findOne({ _id: id, isDeleted: false });
  if (!workspace) throw notFound('Workspace not found.');
  if (workspace.ownerId.toString() !== ownerUser._id.toString()) {
    throw forbidden('You can only manage images for your own workspaces.');
  }

  const target = workspace.images.id(imageId);
  if (!target) throw notFound('Image not found.');

  for (const img of workspace.images) {
    img.isPrimary = img._id.toString() === imageId;
  }
  await workspace.save();
  return workspace;
};
