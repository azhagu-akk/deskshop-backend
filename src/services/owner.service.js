import { BOOKING_STATUS, VERIFICATION_STATUS } from '../constants/index.js';
import {
  Availability,
  Booking,
  Inquiry,
  SpaceOwnerProfile,
  Workspace,
} from '../models/index.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';
import {
  deleteFromCloudinary,
  getSignedDocumentUrl,
  uploadBufferToCloudinary,
} from '../utils/cloudinaryUpload.js';
import { notifyAllAdmins } from './notification.service.js';

const formatOwnerProfile = (profile) => {
  if (!profile) return null;
  const obj = profile.toJSON();
  obj.documents = (obj.documents || []).map((doc) => ({
    ...doc,
    signedUrl: getSignedDocumentUrl(doc.publicId, { fileName: doc.fileName }) || null,
  }));
  return obj;
};

export const upsertOwnerOnboarding = async (userId, payload) => {
  let profile = await SpaceOwnerProfile.findOne({ userId });

  if (!profile) {
    profile = await SpaceOwnerProfile.create({
      userId,
      ...payload,
      verificationStatus: VERIFICATION_STATUS.PENDING,
    });
    return formatOwnerProfile(profile);
  }

  profile.businessName = payload.businessName;
  profile.businessEmail = payload.businessEmail;
  profile.businessPhone = payload.businessPhone;
  profile.taxId = payload.taxId ?? profile.taxId;
  profile.description = payload.description ?? profile.description;
  profile.businessAddress = {
    ...profile.businessAddress.toObject(),
    ...payload.businessAddress,
  };

  // Re-submitting after rejection moves status back to pending for admin re-review
  if (profile.verificationStatus === VERIFICATION_STATUS.REJECTED) {
    profile.verificationStatus = VERIFICATION_STATUS.PENDING;
    profile.rejectionReason = '';
  }

  await profile.save();
  return formatOwnerProfile(profile);
};

export const getOwnerProfile = async (userId) => {
  const profile = await SpaceOwnerProfile.findOne({ userId });
  if (!profile) {
    return null;
  }
  return formatOwnerProfile(profile);
};

export const updateOwnerProfile = async (userId, updates) => {
  const profile = await SpaceOwnerProfile.findOne({ userId });
  if (!profile) {
    throw notFound('Owner business profile not found. Complete onboarding first.');
  }

  if (updates.businessName !== undefined) profile.businessName = updates.businessName;
  if (updates.businessEmail !== undefined) profile.businessEmail = updates.businessEmail;
  if (updates.businessPhone !== undefined) profile.businessPhone = updates.businessPhone;
  if (updates.taxId !== undefined) profile.taxId = updates.taxId;
  if (updates.description !== undefined) profile.description = updates.description;
  if (updates.businessAddress) {
    profile.businessAddress = {
      ...profile.businessAddress.toObject(),
      ...updates.businessAddress,
    };
  }

  await profile.save();
  return formatOwnerProfile(profile);
};

export const uploadOwnerDocument = async (userId, docType, file) => {
  if (!file) {
    throw badRequest('Please attach a document file under field "document".', undefined, 'FILE_MISSING');
  }

  const profile = await SpaceOwnerProfile.findOne({ userId });
  if (!profile) {
    throw notFound('Complete your business profile before uploading verification documents.');
  }

  if (profile.documents.length >= 10) {
    throw badRequest('Maximum of 10 verification documents allowed.', undefined, 'MAX_DOCS_REACHED');
  }

  const isPdf = file.mimetype === 'application/pdf';
  const uploaded = await uploadBufferToCloudinary(file.buffer, {
    folder: 'coworking/documents',
    resourceType: isPdf ? 'raw' : 'image',
    type: 'authenticated',
  });

  profile.documents.push({
    docType,
    url: uploaded.url,
    publicId: uploaded.publicId,
    fileName: file.originalname.slice(0, 120),
    uploadedAt: new Date(),
  });

  if (profile.verificationStatus === VERIFICATION_STATUS.REJECTED) {
    profile.verificationStatus = VERIFICATION_STATUS.PENDING;
    profile.rejectionReason = '';
  }

  await profile.save();

  await notifyAllAdmins({
    type: 'owner_verification',
    title: 'Verification Document Uploaded',
    message: `${profile.businessName} uploaded ${docType.replace('_', ' ')} (${file.originalname.slice(0, 60)}) for review.`,
    entityType: 'owner_profile',
    entityId: profile._id,
  });

  return formatOwnerProfile(profile);
};

export const deleteOwnerDocument = async (userId, docId) => {
  const profile = await SpaceOwnerProfile.findOne({ userId });
  if (!profile) throw notFound('Owner profile not found.');

  if (
    profile.verificationStatus === VERIFICATION_STATUS.APPROVED ||
    profile.verificationStatus === VERIFICATION_STATUS.SUSPENDED
  ) {
    throw forbidden(
      'Documents cannot be deleted while the business profile is approved or suspended.'
    );
  }

  const doc = profile.documents.id(docId);
  if (!doc) throw notFound('Verification document not found.');

  await deleteFromCloudinary(doc.publicId, {
    resourceType: doc.fileName.toLowerCase().endsWith('.pdf') ? 'raw' : 'image',
    type: 'authenticated',
  });

  doc.deleteOne();
  await profile.save();
  return formatOwnerProfile(profile);
};

export const getOwnerDashboardSummary = async (ownerId) => {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [
    workspaces,
    totalBookings,
    pendingBookings,
    confirmedBookings,
    monthlyRevenueAgg,
    recentInquiries,
  ] = await Promise.all([
    Workspace.find({ ownerId, isDeleted: false }).select('_id seatingCapacity verificationStatus'),
    Booking.countDocuments({ ownerId }),
    Booking.countDocuments({ ownerId, status: BOOKING_STATUS.PENDING }),
    Booking.countDocuments({ ownerId, status: BOOKING_STATUS.CONFIRMED }),
    Booking.aggregate([
      {
        $match: {
          ownerId,
          status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED] },
          createdAt: { $gte: monthStart },
        },
      },
      { $group: { _id: null, total: { $sum: '$pricingSnapshot.totalAmount' } } },
    ]),
    Inquiry.find({ ownerId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('userId', 'name email')
      .populate('workspaceId', 'name'),
  ]);

  const workspaceIds = workspaces.map((w) => w._id);
  const totalSeatsCapacity = workspaces.reduce((sum, w) => sum + (w.seatingCapacity || 0), 0);

  const todaySlots =
    workspaceIds.length > 0
      ? await Availability.find({ workspaceId: { $in: workspaceIds }, date: today })
      : [];

  const reservedToday = todaySlots.reduce((sum, s) => sum + s.reservedSeats, 0);
  const blockedToday = todaySlots.reduce((sum, s) => sum + s.blockedSeats, 0);
  const capacityDenominator = todaySlots.reduce((sum, s) => sum + s.totalSeats, 0);

  const utilizationPercent =
    capacityDenominator > 0
      ? Math.min(100, Math.round(((reservedToday + blockedToday) / capacityDenominator) * 100))
      : 0;

  return {
    stats: {
      totalWorkspaces: workspaces.length,
      approvedWorkspaces: workspaces.filter((w) => w.verificationStatus === 'approved').length,
      totalBookings,
      pendingBookings,
      confirmedBookings,
      totalAvailableSeats: Math.max(0, totalSeatsCapacity - reservedToday - blockedToday),
      occupiedSeats: reservedToday + blockedToday,
      utilizationPercent,
      monthlyRevenue: monthlyRevenueAgg[0]?.total || 0,
      currency: 'INR',
    },
    recentInquiries,
  };
};

export const getOwnerWorkspaces = async (ownerId, { page = 1, limit = 10, status }) => {
  const filter = { ownerId, isDeleted: false };
  if (status && Object.values(VERIFICATION_STATUS).includes(status)) {
    filter.verificationStatus = status;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Workspace.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('categoryId', 'name slug')
      .populate('amenities', 'name icon'),
    Workspace.countDocuments(filter),
  ]);

  return { items, total, page, limit };
};
