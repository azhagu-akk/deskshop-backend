import { Router } from 'express';
import mongoose from 'mongoose';
import { BOOKING_STATUS, ROLES } from '../constants/index.js';
import { authorize, requireAuth, requireVerifiedOwner } from '../middlewares/auth.js';
import { Availability, Booking, SpaceOwnerProfile, User, Workspace } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();
router.use(requireAuth);

const formatExcelSafeDate = (isoDate = '') => {
  if (!isoDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const dt = new Date(`${isoDate}T00:00:00.000Z`);
    const readable = dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    // Forces Excel to keep it as text so narrow columns never render ########
    return `="${readable}"`;
  }
  return `="${isoDate}"`;
};

const toCsv = (rows = []) => {
  if (!rows.length) return '\uFEFF';
  const headers = Object.keys(rows[0]);
  const esc = (val) => {
    const str = String(val ?? '');
    if (/^="[^"]*"$/.test(str)) return str; // Preserve Excel text formula untouched
    return `"${str.replace(/"/g, '""')}"`;
  };
  return `\uFEFF${[headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n')}`;
};

const dateFormatForGranularity = (granularity = 'day') => {
  if (granularity === 'month') return '%Y-%m';
  if (granularity === 'week') return '%Y-W%V';
  return '%Y-%m-%d';
};

const buildBookingAnalytics = async ({ matchFilter = {}, granularity = 'day' }) => {
  const dateFmt = dateFormatForGranularity(granularity);

  const [series, summaryAgg, byType, byCity] = await Promise.all([
    Booking.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: { $dateToString: { format: dateFmt, date: '$createdAt' } },
          bookings: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [
                { $in: ['$status', [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED]] },
                '$pricingSnapshot.totalAmount',
                0,
              ],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, period: '$_id', bookings: 1, revenue: 1 } },
    ]),
    Booking.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: null,
          totalBookings: { $sum: 1 },
          confirmedOrCompleted: {
            $sum: {
              $cond: [
                { $in: ['$status', [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED]] },
                1,
                0,
              ],
            },
          },
          totalRevenue: {
            $sum: {
              $cond: [
                { $in: ['$status', [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED]] },
                '$pricingSnapshot.totalAmount',
                0,
              ],
            },
          },
        },
      },
    ]),
    Booking.aggregate([
      { $match: matchFilter },
      { $lookup: { from: 'workspaces', localField: 'workspaceId', foreignField: '_id', as: 'ws' } },
      { $unwind: '$ws' },
      { $group: { _id: '$ws.workspaceType', bookings: { $sum: 1 } } },
      { $project: { _id: 0, workspaceType: '$_id', bookings: 1 } },
      { $sort: { bookings: -1 } },
    ]),
    Booking.aggregate([
      { $match: matchFilter },
      { $lookup: { from: 'workspaces', localField: 'workspaceId', foreignField: '_id', as: 'ws' } },
      { $unwind: '$ws' },
      { $group: { _id: '$ws.address.city', bookings: { $sum: 1 } } },
      { $project: { _id: 0, city: '$_id', bookings: 1 } },
      { $sort: { bookings: -1 } },
      { $limit: 8 },
    ]),
  ]);

  const s = summaryAgg[0] || { totalBookings: 0, confirmedOrCompleted: 0, totalRevenue: 0 };
  return {
    currency: 'INR',
    series,
    summary: {
      totalBookings: s.totalBookings,
      totalRevenue: s.totalRevenue,
      conversionRate:
        s.totalBookings > 0 ? Math.round((s.confirmedOrCompleted / s.totalBookings) * 100) : 0,
      averageBookingValue:
        s.confirmedOrCompleted > 0 ? Math.round(s.totalRevenue / s.confirmedOrCompleted) : 0,
    },
    popularWorkspaceTypes: byType,
    popularLocations: byCity,
  };
};

const parseDateBoundary = (value, isEnd = false) => {
  const str = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T${isEnd ? '23:59:59.999' : '00:00:00.000'}Z`);
  }
  return new Date(str);
};

router.get(
  '/owner/overview',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const matchFilter = { ownerId: new mongoose.Types.ObjectId(req.user._id) };
    if (req.query.workspaceId && mongoose.Types.ObjectId.isValid(req.query.workspaceId)) {
      matchFilter.workspaceId = new mongoose.Types.ObjectId(req.query.workspaceId);
    }
    if (req.query.from || req.query.to) {
      matchFilter.createdAt = {};
      if (req.query.from) matchFilter.createdAt.$gte = parseDateBoundary(req.query.from, false);
      if (req.query.to) matchFilter.createdAt.$lte = parseDateBoundary(req.query.to, true);
    }

    const analytics = await buildBookingAnalytics({
      matchFilter,
      granularity: req.query.granularity || 'day',
    });

    const [ownerWorkspaceIds, ownerProfile] = await Promise.all([
      Workspace.find({ ownerId: req.user._id, isDeleted: false }).distinct('_id'),
      SpaceOwnerProfile.findOne({ userId: req.user._id }).select('businessName businessEmail'),
    ]);
    const slots = await Availability.find({ workspaceId: { $in: ownerWorkspaceIds } });
    const cap = slots.reduce((sum, x) => sum + x.totalSeats, 0);
    const used = slots.reduce((sum, x) => sum + x.reservedSeats + x.blockedSeats, 0);
    analytics.summary.utilizationPercent = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
    analytics.business = {
      businessName: ownerProfile?.businessName || '',
      businessEmail: ownerProfile?.businessEmail || req.user.email,
    };

    return sendSuccess(res, { message: 'Owner analytics retrieved.', data: analytics });
  })
);

router.get(
  '/owner/export',
  requireVerifiedOwner,
  asyncHandler(async (req, res) => {
    const matchFilter = { ownerId: req.user._id };
    if (req.query.from || req.query.to) {
      matchFilter.createdAt = {};
      if (req.query.from) matchFilter.createdAt.$gte = parseDateBoundary(req.query.from, false);
      if (req.query.to) matchFilter.createdAt.$lte = parseDateBoundary(req.query.to, true);
    }

    const bookings = await Booking.find(matchFilter)
      .sort({ createdAt: -1 })
      .limit(1000)
      .populate('workspaceId', 'name address.city')
      .populate('userId', 'name email');

    const rows = bookings.map((b) => ({
      Reference: b.bookingReference,
      Workspace: b.workspaceId?.name || '',
      City: b.workspaceId?.address?.city || '',
      Customer: b.userId?.name || '',
      Date: formatExcelSafeDate(b.bookingDate),
      StartTime: b.startTime,
      EndTime: b.endTime,
      Seats: b.numberOfPersons,
      AmountINR: b.pricingSnapshot?.totalAmount || 0,
      Status: b.status,
    }));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="owner-bookings-report.csv"');
    return res.status(200).send(toCsv(rows));
  })
);

router.get(
  '/admin/overview',
  authorize(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const matchFilter = {};
    if (req.query.from || req.query.to) {
      matchFilter.createdAt = {};
      if (req.query.from) matchFilter.createdAt.$gte = parseDateBoundary(req.query.from, false);
      if (req.query.to) matchFilter.createdAt.$lte = parseDateBoundary(req.query.to, true);
    }

    const analytics = await buildBookingAnalytics({
      matchFilter,
      granularity: req.query.granularity || 'day',
    });

    const userGrowth = await User.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          users: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, period: '$_id', users: 1 } },
    ]);

    return sendSuccess(res, {
      message: 'Platform analytics retrieved.',
      data: { ...analytics, userGrowth },
    });
  })
);

router.get(
  '/admin/export',
  authorize(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const matchFilter = {};
    if (req.query.from || req.query.to) {
      matchFilter.createdAt = {};
      if (req.query.from) matchFilter.createdAt.$gte = parseDateBoundary(req.query.from, false);
      if (req.query.to) matchFilter.createdAt.$lte = parseDateBoundary(req.query.to, true);
    }

    const bookings = await Booking.find(matchFilter)
      .sort({ createdAt: -1 })
      .limit(2000)
      .populate('workspaceId', 'name address.city')
      .populate('ownerId', 'name email')
      .populate('userId', 'name email');

    const rows = bookings.map((b) => ({
      Reference: b.bookingReference,
      Workspace: b.workspaceId?.name || '',
      City: b.workspaceId?.address?.city || '',
      Owner: b.ownerId?.name || b.ownerId?.email || '',
      Customer: b.userId?.name || b.userId?.email || '',
      CustomerEmail: b.userId?.email || '',
      Date: formatExcelSafeDate(b.bookingDate),
      StartTime: b.startTime,
      EndTime: b.endTime,
      Seats: b.numberOfPersons,
      AmountINR: b.pricingSnapshot?.totalAmount || 0,
      Status: b.status,
    }));

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="platform-report.csv"');
    return res.status(200).send(toCsv(rows));
  })
);

export default router;
