import { VERIFICATION_STATUS } from '../constants/index.js';
import { Availability, SpaceOwnerProfile, Workspace } from '../models/index.js';

/**
 * Transparent rule-based weighted workspace matching engine.
 * Weights strictly total 100%:
 * - Team capacity:       25%
 * - Area suitability:    20%
 * - Budget compatibility:20%
 * - Location preference: 15%
 * - Amenities:           15%
 * - Workspace type:       5%
 * Environment preference acts as a secondary tie-breaker & display score.
 */
export const MATCH_WEIGHTS = Object.freeze({
  capacity: 0.25,
  area: 0.2,
  budget: 0.2,
  location: 0.15,
  amenities: 0.15,
  workspaceType: 0.05,
});

const TYPE_COMPATIBILITY = {
  private_cabin: ['dedicated_desk', 'conference_room'],
  shared_desk: ['dedicated_desk'],
  dedicated_desk: ['private_cabin', 'shared_desk'],
  meeting_room: ['conference_room'],
  conference_room: ['meeting_room', 'private_cabin'],
  virtual_office: [],
};

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const normalizePrice = (workspace, unit = 'hourly') => {
  const p = workspace.pricing || {};
  if (unit === 'daily') {
    if (p.dailyRate != null) return p.dailyRate;
    if (p.hourlyRate != null) return p.hourlyRate * 8;
    if (p.monthlyRate != null) return Math.round(p.monthlyRate / 22);
  } else if (unit === 'monthly') {
    if (p.monthlyRate != null) return p.monthlyRate;
    if (p.dailyRate != null) return p.dailyRate * 22;
    if (p.hourlyRate != null) return p.hourlyRate * 160;
  } else {
    if (p.hourlyRate != null) return p.hourlyRate;
    if (p.dailyRate != null) return Math.round(p.dailyRate / 8);
    if (p.monthlyRate != null) return Math.round(p.monthlyRate / 160);
  }
  return null;
};

export const scoreWorkspaceMatch = (workspace, criteria = {}) => {
  const reasons = [];
  const tradeoffs = [];
  const relaxedConstraints = [];

  // 1. Capacity (25%)
  const teamSize = Math.max(1, Number(criteria.teamSize) || 1);
  const seats = Number(workspace.seatingCapacity) || 0;
  const capRatio = seats / teamSize;
  let capacityScore = 0;

  if (capRatio >= 1 && capRatio <= 1.3) {
    capacityScore = 100;
    reasons.push(`Ideal capacity fit for ${teamSize} (${seats} seats available)`);
  } else if (capRatio > 1.3 && capRatio <= 2.0) {
    capacityScore = 85;
    reasons.push(`Comfortable room for ${teamSize} with growth headroom (${seats} seats)`);
  } else if (capRatio > 2.0) {
    capacityScore = Math.max(45, Math.round(85 - (capRatio - 2) * 10));
    tradeoffs.push(`Larger than required (${seats} seats for team of ${teamSize})`);
  } else {
    capacityScore = Math.max(0, Math.round(capRatio * 100));
    relaxedConstraints.push(`Seats ${seats} (below requested team size of ${teamSize})`);
  }

  // 2. Area suitability (20%)
  const reqArea = Number(criteria.requiredAreaSqFt) || 0;
  const wsArea = Number(workspace.totalAreaSqFt) || 0;
  let areaScore = 80;
  if (reqArea > 0) {
    const areaRatio = wsArea / reqArea;
    if (areaRatio >= 1 && areaRatio <= 1.5) {
      areaScore = 100;
      reasons.push(`Area fits comfortably (${wsArea} sq. ft. for ${reqArea} sq. ft. needed)`);
    } else if (areaRatio > 1.5) {
      areaScore = Math.max(75, Math.round(100 - (areaRatio - 1.5) * 10));
      tradeoffs.push(`Space is larger than needed (${wsArea} sq. ft.)`);
    } else {
      areaScore = Math.max(0, Math.round(areaRatio * 100));
      relaxedConstraints.push(`Area is ${wsArea} sq. ft. (below ${reqArea} sq. ft. target)`);
    }
  }

  // 3. Budget compatibility (20%)
  const priceUnit = criteria.priceUnit || 'hourly';
  const maxBudget = Number(criteria.maxBudget) || 0;
  const normalizedPrice = normalizePrice(workspace, priceUnit);
  let budgetScore = 80;

  if (maxBudget > 0 && normalizedPrice != null) {
    if (normalizedPrice <= maxBudget) {
      const ratio = normalizedPrice / maxBudget;
      budgetScore = ratio <= 0.85 ? 100 : Math.round(100 - (ratio - 0.85) * 66);
      const pctBelow = Math.round(((maxBudget - normalizedPrice) / maxBudget) * 100);
      reasons.push(
        pctBelow > 0
          ? `${pctBelow}% under your ₹${maxBudget}/${priceUnit} budget (₹${normalizedPrice})`
          : `Matches your ₹${maxBudget}/${priceUnit} budget`
      );
    } else {
      const overPct = Math.round(((normalizedPrice - maxBudget) / maxBudget) * 100);
      budgetScore = Math.max(0, Math.round(100 - overPct * 2));
      const msg = `${overPct}% above your ₹${maxBudget}/${priceUnit} budget (₹${normalizedPrice})`;
      if (overPct <= 15 && !criteria.strictBudget) {
        tradeoffs.push(msg);
      } else {
        relaxedConstraints.push(msg);
      }
    }
  } else if (maxBudget > 0 && normalizedPrice == null) {
    budgetScore = 40;
    tradeoffs.push('Pricing requires custom inquiry');
  }

  // 4. Location preference (15%)
  let locationScore = 70;
  const hasUserCoords =
    criteria.coordinates?.lat != null && criteria.coordinates?.lng != null;
  const wsCoords = Array.isArray(workspace.location?.coordinates)
    ? workspace.location.coordinates
    : workspace.location?.coordinates?.coordinates;
  const hasWsCoords =
    Array.isArray(wsCoords) && wsCoords.length === 2 && (wsCoords[0] !== 0 || wsCoords[1] !== 0);

  if (hasUserCoords && hasWsCoords) {
    const distanceKm = haversineKm(
      Number(criteria.coordinates.lat),
      Number(criteria.coordinates.lng),
      wsCoords[1],
      wsCoords[0]
    );
    if (distanceKm <= 2) locationScore = 100;
    else if (distanceKm <= 5) locationScore = 88;
    else if (distanceKm <= 10) locationScore = 72;
    else if (distanceKm <= 20) locationScore = 50;
    else locationScore = 25;

    if (distanceKm <= 5) {
      reasons.push(`Located only ${distanceKm.toFixed(1)} km from your preferred area`);
    } else {
      tradeoffs.push(`${distanceKm.toFixed(1)} km from your preferred coordinates`);
    }
  } else if (criteria.preferredCity && criteria.preferredCity.trim()) {
    const wanted = criteria.preferredCity.trim().toLowerCase();
    const city = String(workspace.address?.city || '').toLowerCase();
    const state = String(workspace.address?.state || '').toLowerCase();
    if (city === wanted) {
      locationScore = 100;
      reasons.push(`Located in your preferred city (${workspace.address.city})`);
    } else if (city.includes(wanted) || state.includes(wanted)) {
      locationScore = 75;
      reasons.push(`Near your preferred location (${workspace.address.city})`);
    } else {
      locationScore = 25;
      relaxedConstraints.push(`Located in ${workspace.address?.city || 'another city'}`);
    }
  }

  // 5. Amenities (15%)
  const wsAmenityIds = new Set(
    (workspace.amenities || []).map((a) => (a._id ? a._id.toString() : String(a)))
  );
  const reqAmenities = (criteria.requiredAmenities || []).map(String);
  const prefAmenities = (criteria.preferredAmenities || []).map(String);
  let amenityScore = 80;

  if (reqAmenities.length > 0 || prefAmenities.length > 0) {
    const matchedReq = reqAmenities.filter((id) => wsAmenityIds.has(id)).length;
    const matchedPref = prefAmenities.filter((id) => wsAmenityIds.has(id)).length;
    const weightedTotal = reqAmenities.length * 2 + prefAmenities.length;
    const weightedMatched = matchedReq * 2 + matchedPref;
    amenityScore = weightedTotal > 0 ? Math.round((weightedMatched / weightedTotal) * 100) : 80;

    if (reqAmenities.length > 0 && matchedReq < reqAmenities.length) {
      relaxedConstraints.push(
        `Missing ${reqAmenities.length - matchedReq} required amenit${
          reqAmenities.length - matchedReq === 1 ? 'y' : 'ies'
        }`
      );
    } else if (weightedMatched > 0) {
      reasons.push(
        `Matches ${matchedReq + matchedPref}/${reqAmenities.length + prefAmenities.length} requested amenities`
      );
    }
  }

  // 6. Workspace type (5%)
  let workspaceTypeScore = 80;
  if (criteria.workspaceType) {
    if (workspace.workspaceType === criteria.workspaceType) {
      workspaceTypeScore = 100;
      reasons.push(`Exact workspace type match (${workspace.workspaceType.replace('_', ' ')})`);
    } else if ((TYPE_COMPATIBILITY[criteria.workspaceType] || []).includes(workspace.workspaceType)) {
      workspaceTypeScore = 60;
      tradeoffs.push(`Similar type offered (${workspace.workspaceType.replace('_', ' ')})`);
    } else {
      workspaceTypeScore = 20;
      tradeoffs.push(`Different workspace type (${workspace.workspaceType.replace('_', ' ')})`);
    }
  }

  // Environment fit (secondary tie-breaker)
  const expectedEnv = criteria.expectedEnvironment || [];
  const wsEnv = new Set(workspace.environmentTags || []);
  let environmentFit = 100;
  if (expectedEnv.length > 0) {
    const matchedEnv = expectedEnv.filter((tag) => wsEnv.has(tag)).length;
    environmentFit = Math.round((matchedEnv / expectedEnv.length) * 100);
    if (matchedEnv > 0) {
      reasons.push(`Environment matches ${matchedEnv}/${expectedEnv.length} preference(s)`);
    }
  }

  const totalScore = Math.round(
    capacityScore * MATCH_WEIGHTS.capacity +
      areaScore * MATCH_WEIGHTS.area +
      budgetScore * MATCH_WEIGHTS.budget +
      locationScore * MATCH_WEIGHTS.location +
      amenityScore * MATCH_WEIGHTS.amenities +
      workspaceTypeScore * MATCH_WEIGHTS.workspaceType
  );

  return {
    workspace,
    matchScore: Math.max(0, Math.min(100, totalScore)),
    environmentFit,
    normalizedPrice,
    priceUnit,
    breakdown: {
      capacity: { raw: capacityScore, weight: 25, weighted: +(capacityScore * 0.25).toFixed(1) },
      area: { raw: areaScore, weight: 20, weighted: +(areaScore * 0.2).toFixed(1) },
      budget: { raw: budgetScore, weight: 20, weighted: +(budgetScore * 0.2).toFixed(1) },
      location: { raw: locationScore, weight: 15, weighted: +(locationScore * 0.15).toFixed(1) },
      amenities: { raw: amenityScore, weight: 15, weighted: +(amenityScore * 0.15).toFixed(1) },
      workspaceType: {
        raw: workspaceTypeScore,
        weight: 5,
        weighted: +(workspaceTypeScore * 0.05).toFixed(1),
      },
    },
    reasons,
    tradeoffs,
    relaxedConstraints,
    isHardMatch: relaxedConstraints.length === 0,
  };
};

export const getRecommendations = async (criteria = {}) => {
  const limit = Math.min(20, Math.max(1, Number(criteria.limit) || 10));
  const approvedOwners = await SpaceOwnerProfile.find({
    verificationStatus: VERIFICATION_STATUS.APPROVED,
  }).distinct('_id');

  const query = {
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
    isDeleted: false,
    ownerProfileId: { $in: approvedOwners },
  };

  if (criteria.date && criteria.startTime && criteria.endTime) {
    const persons = Math.max(1, Number(criteria.teamSize) || 1);
    const unavailable = await Availability.find({
      date: criteria.date,
      slotStart: { $lt: criteria.endTime },
      slotEnd: { $gt: criteria.startTime },
      $or: [
        { isBlocked: true },
        {
          $expr: {
            $lt: [{ $subtract: ['$totalSeats', { $add: ['$reservedSeats', '$blockedSeats'] }] }, persons],
          },
        },
      ],
    }).distinct('workspaceId');
    if (unavailable.length) query._id = { $nin: unavailable };
  }

  const workspaces = await Workspace.find(query)
    .populate('categoryId', 'name slug')
    .populate('amenities', 'name slug icon category')
    .limit(200);

  const scored = workspaces.map((ws) => scoreWorkspaceMatch(ws, criteria));
  scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (b.environmentFit !== a.environmentFit) return b.environmentFit - a.environmentFit;
    return (b.workspace.ratingSummary?.average || 0) - (a.workspace.ratingSummary?.average || 0);
  });

  return {
    algorithm: 'rule_based_weighted_v1',
    weightsUsed: {
      capacity: 25,
      area: 20,
      budget: 20,
      location: 15,
      amenities: 15,
      workspaceType: 5,
    },
    recommended: scored.filter((item) => item.isHardMatch).slice(0, limit),
    alternatives: scored.filter((item) => !item.isHardMatch).slice(0, Math.min(6, limit)),
  };
};
