export const ROLES = Object.freeze({
  USER: 'user',
  OWNER: 'owner',
  ADMIN: 'admin',
});

export const ACCOUNT_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
});

export const VERIFICATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
});

export const WORKSPACE_TYPES = Object.freeze([
  'private_cabin',
  'shared_desk',
  'dedicated_desk',
  'meeting_room',
  'conference_room',
  'virtual_office',
]);

export const ENVIRONMENT_TAGS = Object.freeze([
  'quiet',
  'collaborative',
  'networking',
  'private',
  'team_friendly',
  'executive',
]);

export const BOOKING_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
});

export const INQUIRY_STATUS = Object.freeze({
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  RESPONDED: 'responded',
  CLOSED: 'closed',
});

export const MEETING_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
});

export const REVIEW_STATUS = Object.freeze({
  PUBLISHED: 'published',
  FLAGGED: 'flagged',
  REMOVED: 'removed',
});

export const SOCKET_EVENTS = Object.freeze({
  WORKSPACE_JOIN: 'workspace:join',
  WORKSPACE_LEAVE: 'workspace:leave',
  WORKSPACE_AVAILABILITY_UPDATE: 'workspace:availability:update',
  BOOKING_CREATED: 'booking:created',
  BOOKING_APPROVED: 'booking:approved',
  BOOKING_REJECTED: 'booking:rejected',
  BOOKING_CANCELLED: 'booking:cancelled',
  INQUIRY_RECEIVED: 'inquiry:received',
  INQUIRY_RESPONDED: 'inquiry:responded',
  MEETING_UPDATED: 'meeting:updated',
  NOTIFICATION_NEW: 'notification:new',
});

export const CURRENCIES = Object.freeze({
  INR: 'INR',
  USD: 'USD',
});
