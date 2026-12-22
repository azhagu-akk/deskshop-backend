import { Router } from 'express';
import {
  ACCOUNT_STATUS,
  BOOKING_STATUS,
  REVIEW_STATUS,
  ROLES,
  VERIFICATION_STATUS,
} from '../constants/index.js';
import { authorize, requireAuth } from '../middlewares/auth.js';
import {
  AuditLog,
  Availability,
  Booking,
  Inquiry,
  PlatformSetting,
  RefreshToken,
  Review,
  SpaceOwnerProfile,
  User,
  Workspace,
  WorkspaceCategory,
} from '../models/index.js';
import { dispatchNotification } from '../services/notification.service.js';
import { recalculateWorkspaceRating } from './review.routes.js';
import { badRequest, notFound } from '../utils/AppError.js';
import { getSignedDocumentUrl } from '../utils/cloudinaryUpload.js';
import { slugify } from '../utils/slug.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPaginationMeta, sendCreated, sendSuccess } from '../utils/apiResponse.js';

const router = Router();
router.use(requireAuth, authorize(ROLES.ADMIN));

const writeAudit = async (req, { action, targetType, targetId = null, metadata = {} }) => {
  await AuditLog.create({
    actorId: req.user._id,
    actorRole: req.user.role,
    action,
    targetType,
    targetId,
    metadata,
    ipAddress: req.ip || '',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
  });
};

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const [
      totalUsers,
      totalOwners,
      totalWorkspaces,
      totalBookings,
      pendingOwners,
      pendingWorkspaces,
      activeBookings,
      flaggedReviews,
      revenueAgg,
      todaySlots,
    ] = await Promise.all([
      User.countDocuments({ role: ROLES.USER }),
      SpaceOwnerProfile.countDocuments(),
      Workspace.countDocuments({ isDeleted: false }),
      Booking.countDocuments(),
      SpaceOwnerProfile.countDocuments({ verificationStatus: VERIFICATION_STATUS.PENDING }),
      Workspace.countDocuments({ isDeleted: false, verificationStatus: VERIFICATION_STATUS.PENDING }),
      Booking.countDocuments({ status: { $in: [BOOKING_STATUS.PENDING, BOOKING_STATUS.CONFIRMED] } }),
      Review.countDocuments({ status: REVIEW_STATUS.FLAGGED }),
      Booking.aggregate([
        { $match: { status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED] } } },
        { $group: { _id: null, total: { $sum: '$pricingSnapshot.totalAmount' } } },
      ]),
      Availability.find({ date: today }).select('totalSeats reservedSeats blockedSeats'),
    ]);

    const cap = todaySlots.reduce((s, x) => s + x.totalSeats, 0);
    const used = todaySlots.reduce((s, x) => s + x.reservedSeats + x.blockedSeats, 0);

    return sendSuccess(res, {
      message: 'Admin dashboard statistics retrieved.',
      data: {
        stats: {
          totalUsers,
          totalOwners,
          totalWorkspaces,
          totalBookings,
          pendingVerifications: pendingOwners + pendingWorkspaces,
          pendingOwners,
          pendingWorkspaces,
          activeBookings,
          flaggedReviews,
          platformRevenue: revenueAgg[0]?.total || 0,
          utilizationPercent: cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0,
          currency: 'INR',
        },
      },
    });
  })
);

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filter = {};
    if (req.query.role && typeof req.query.role === 'string' && Object.values(ROLES).includes(req.query.role)) {
      filter.role = req.query.role;
    }
    if (req.query.status && typeof req.query.status === 'string' && Object.values(ACCOUNT_STATUS).includes(req.query.status)) {
      filter.accountStatus = req.query.status;
    }
    if (req.query.q && typeof req.query.q === 'string' && req.query.q.trim()) {
      const rx = new RegExp(req.query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }];
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Users retrieved.',
      data: { users },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.patch(
  '/users/:id/status',
  asyncHandler(async (req, res) => {
    const { accountStatus, reason = '' } = req.body;
    if (!Object.values(ACCOUNT_STATUS).includes(accountStatus)) {
      throw badRequest('Invalid account status.');
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { accountStatus, suspensionReason: accountStatus === 'suspended' ? reason : '' },
      { new: true }
    );
    if (!user) throw notFound('User not found.');

    if (accountStatus === ACCOUNT_STATUS.SUSPENDED) {
      await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    }

    await writeAudit(req, {
      action: accountStatus === 'suspended' ? 'USER_SUSPENDED' : 'USER_ACTIVATED',
      targetType: 'User',
      targetId: user._id,
      metadata: { reason, email: user.email },
    });

    return sendSuccess(res, { message: `User account ${accountStatus}.`, data: { user } });
  })
);

router.get(
  '/owners',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filter = {};
    if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;
    if (req.query.q) {
      const rx = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ businessName: rx }, { businessEmail: rx }];
    }

    const [owners, total] = await Promise.all([
      SpaceOwnerProfile.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email phone accountStatus'),
      SpaceOwnerProfile.countDocuments(filter),
    ]);

    const ownerProfileIds = owners.map((o) => o._id);
    const wsCounts =
      ownerProfileIds.length > 0
        ? await Workspace.aggregate([
            { $match: { ownerProfileId: { $in: ownerProfileIds }, isDeleted: false } },
            {
              $group: {
                _id: '$ownerProfileId',
                total: { $sum: 1 },
                approved: {
                  $sum: { $cond: [{ $eq: ['$verificationStatus', VERIFICATION_STATUS.APPROVED] }, 1, 0] },
                },
                live: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$verificationStatus', VERIFICATION_STATUS.APPROVED] },
                          { $eq: ['$isPublished', true] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ])
        : [];
    const countMap = new Map(wsCounts.map((row) => [row._id.toString(), row]));

    const enriched = owners.map((o) => {
      const json = o.toJSON();
      const counts = countMap.get(o._id.toString()) || { total: 0, approved: 0, live: 0 };
      json.workspaceCount = counts.total;
      json.approvedWorkspaceCount = counts.approved;
      json.liveWorkspaceCount = counts.live;
      json.documents = (json.documents || []).map((d) => ({
        ...d,
        signedUrl: getSignedDocumentUrl(d.publicId, { fileName: d.fileName }) || null,
      }));
      return json;
    });

    return sendSuccess(res, {
      message: 'Owners retrieved.',
      data: { owners: enriched },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.patch(
  '/owners/:id/verify',
  asyncHandler(async (req, res) => {
    const { status, reason = '' } = req.body;
    if (![VERIFICATION_STATUS.APPROVED, VERIFICATION_STATUS.REJECTED, VERIFICATION_STATUS.SUSPENDED].includes(status)) {
      throw badRequest('Invalid verification status.');
    }

    const owner = await SpaceOwnerProfile.findByIdAndUpdate(
      req.params.id,
      {
        verificationStatus: status,
        rejectionReason: status === VERIFICATION_STATUS.APPROVED ? '' : reason,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      },
      { new: true }
    );
    if (!owner) throw notFound('Owner profile not found.');

    await writeAudit(req, {
      action: `OWNER_${status.toUpperCase()}`,
      targetType: 'SpaceOwnerProfile',
      targetId: owner._id,
      metadata: { businessName: owner.businessName, reason },
    });

    await dispatchNotification({
      recipientId: owner.userId,
      type: 'owner_verification',
      title: `Business Verification ${status}`,
      message: `Your business "${owner.businessName}" has been ${status}.${reason ? ` Note: ${reason}` : ''}`,
      entityType: 'owner_profile',
      entityId: owner._id,
      emailSubject: `Owner verification update — ${status}`,
    });

    return sendSuccess(res, { message: `Owner marked ${status}.`, data: { owner } });
  })
);

router.get(
  '/workspaces',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filter = { isDeleted: false };
    const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    if (
      req.query.verificationStatus &&
      typeof req.query.verificationStatus === 'string' &&
      Object.values(VERIFICATION_STATUS).includes(req.query.verificationStatus)
    ) {
      filter.verificationStatus = req.query.verificationStatus;
    }
    if (req.query.q && typeof req.query.q === 'string' && req.query.q.trim()) {
      const rx = new RegExp(escapeRegex(req.query.q.trim()), 'i');
      filter.$or = [{ name: rx }, { 'address.city': rx }];
    }
    if (req.query.business && typeof req.query.business === 'string' && req.query.business.trim()) {
      const rx = new RegExp(escapeRegex(req.query.business.trim()), 'i');
      const matchingProfiles = await SpaceOwnerProfile.find({ businessName: rx }).select('_id').lean();
      filter.ownerProfileId = { $in: matchingProfiles.map((p) => p._id) };
    }
    if (req.query.owner && typeof req.query.owner === 'string' && req.query.owner.trim()) {
      const rx = new RegExp(escapeRegex(req.query.owner.trim()), 'i');
      const matchingUsers = await User.find({ $or: [{ name: rx }, { email: rx }] }).select('_id').lean();
      filter.ownerId = { $in: matchingUsers.map((u) => u._id) };
    }

    const [workspaces, total] = await Promise.all([
      Workspace.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('ownerId', 'name email')
        .populate('ownerProfileId', 'businessName verificationStatus')
        .populate('categoryId', 'name'),
      Workspace.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Workspaces retrieved.',
      data: { workspaces },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.patch(
  '/workspaces/:id/verify',
  asyncHandler(async (req, res) => {
    const { status, reason = '' } = req.body;
    if (![VERIFICATION_STATUS.APPROVED, VERIFICATION_STATUS.REJECTED, VERIFICATION_STATUS.SUSPENDED].includes(status)) {
      throw badRequest('Invalid verification status.');
    }

    const workspace = await Workspace.findByIdAndUpdate(
      req.params.id,
      {
        verificationStatus: status,
        rejectionReason: status === VERIFICATION_STATUS.APPROVED ? '' : reason,
        ...(status !== VERIFICATION_STATUS.APPROVED ? { isPublished: false } : {}),
      },
      { new: true }
    );
    if (!workspace) throw notFound('Workspace not found.');

    await writeAudit(req, {
      action: `WORKSPACE_${status.toUpperCase()}`,
      targetType: 'Workspace',
      targetId: workspace._id,
      metadata: { name: workspace.name, reason },
    });

    await dispatchNotification({
      recipientId: workspace.ownerId,
      type: 'workspace_verification',
      title: `Workspace ${status}`,
      message: `Listing "${workspace.name}" has been ${status}.${reason ? ` Note: ${reason}` : ''}`,
      entityType: 'workspace',
      entityId: workspace._id,
      emailSubject: `Workspace review — ${workspace.name}`,
    });

    return sendSuccess(res, { message: `Workspace marked ${status}.`, data: { workspace } });
  })
);

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await WorkspaceCategory.find().sort({ name: 1 });
    return sendSuccess(res, { message: 'Categories retrieved.', data: { categories } });
  })
);

router.post(
  '/categories',
  asyncHandler(async (req, res) => {
    const { name, description = '', icon = 'Building2' } = req.body;
    if (!name) throw badRequest('Category name is required.');
    const category = await WorkspaceCategory.create({
      name,
      slug: slugify(name),
      description,
      icon,
    });
    await writeAudit(req, { action: 'CATEGORY_CREATED', targetType: 'WorkspaceCategory', targetId: category._id });
    return sendCreated(res, { message: 'Category created.', data: { category } });
  })
);

router.patch(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const updates = { ...req.body };
    if (updates.name) updates.slug = slugify(updates.name);
    const category = await WorkspaceCategory.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!category) throw notFound('Category not found.');
    return sendSuccess(res, { message: 'Category updated.', data: { category } });
  })
);

router.get(
  '/bookings',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.q) filter.bookingReference = new RegExp(req.query.q, 'i');

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email')
        .populate('workspaceId', 'name address.city'),
      Booking.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Bookings retrieved.',
      data: { bookings },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/inquiries',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filter = req.query.status ? { status: req.query.status } : {};
    const [inquiries, total] = await Promise.all([
      Inquiry.find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email')
        .populate('workspaceId', 'name'),
      Inquiry.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Inquiries retrieved.',
      data: { inquiries },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/reviews',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.reportedOnly === 'true') filter.reportCount = { $gt: 0 };

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .sort({ reportCount: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email')
        .populate('workspaceId', 'name'),
      Review.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Reviews retrieved.',
      data: { reviews },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.patch(
  '/reviews/:id/moderate',
  asyncHandler(async (req, res) => {
    const { status, reason = '' } = req.body;
    if (![REVIEW_STATUS.PUBLISHED, REVIEW_STATUS.REMOVED].includes(status)) {
      throw badRequest('Invalid moderation status.');
    }
    const review = await Review.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!review) throw notFound('Review not found.');

    await recalculateWorkspaceRating(review.workspaceId);
    await writeAudit(req, {
      action: `REVIEW_${status.toUpperCase()}`,
      targetType: 'Review',
      targetId: review._id,
      metadata: { reason },
    });

    return sendSuccess(res, { message: `Review marked ${status}.`, data: { review } });
  })
);

router.get(
  '/audit-logs',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const filter = {};
    if (req.query.action) filter.action = req.query.action;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('actorId', 'name email role'),
      AuditLog.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Audit logs retrieved.',
      data: { logs },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const settings = await PlatformSetting.findOneAndUpdate(
      { key: 'global' },
      { $setOnInsert: { key: 'global', defaultCurrency: 'INR', instantBookDefault: false, smsNotificationsEnabled: false } },
      { upsert: true, new: true }
    );
    return sendSuccess(res, { message: 'Platform settings retrieved.', data: { settings } });
  })
);

router.patch(
  '/settings',
  asyncHandler(async (req, res) => {
    const settings = await PlatformSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: req.body },
      { upsert: true, new: true }
    );
    await writeAudit(req, { action: 'SETTINGS_UPDATED', targetType: 'PlatformSetting', metadata: req.body });
    return sendSuccess(res, { message: 'Platform settings updated.', data: { settings } });
  })
);

export default router;
