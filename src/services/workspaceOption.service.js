import { ENVIRONMENT_TAGS, ROLES, WORKSPACE_TYPES } from '../constants/index.js';
import { WorkspaceOption } from '../models/index.js';
import { OPTION_KINDS } from '../models/WorkspaceOption.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/AppError.js';

const toLabel = (value = '') =>
  String(value)
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

export const toOptionValue = (input = '') =>
  String(input)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);

const DEFAULT_LABELS = {
  private_cabin: 'Private Cabin',
  shared_desk: 'Shared Desk',
  dedicated_desk: 'Dedicated Desk',
  meeting_room: 'Meeting Room',
  conference_room: 'Conference Room',
  virtual_office: 'Virtual Office',
  quiet: 'Quiet Focus',
  collaborative: 'Collaborative',
  networking: 'Networking',
  private: 'Private Area',
  team_friendly: 'Team Friendly',
  executive: 'Executive',
  business_registration: 'Business Registration',
  identity_proof: 'Identity Proof',
  address_proof: 'Address Proof',
  other: 'Other Document',
};

const DEFAULT_DOCUMENT_TYPES = [
  'business_registration',
  'identity_proof',
  'address_proof',
  'other',
];

let defaultsSeeded = false;

export const ensureDefaultWorkspaceOptions = async () => {
  if (defaultsSeeded) return;
  try {
    const [existingGlobalCount, existingDocTypeCount] = await Promise.all([
      WorkspaceOption.countDocuments({
        scope: 'global',
        kind: { $in: [OPTION_KINDS.WORKSPACE_TYPE, OPTION_KINDS.ENVIRONMENT_TAG] },
      }),
      WorkspaceOption.countDocuments({
        scope: 'global',
        kind: OPTION_KINDS.DOCUMENT_TYPE,
      }),
    ]);

    const toInsert = [];
    if (existingGlobalCount === 0) {
      toInsert.push(
        ...WORKSPACE_TYPES.map((value) => ({
          kind: OPTION_KINDS.WORKSPACE_TYPE,
          value,
          label: DEFAULT_LABELS[value] || toLabel(value),
          scope: 'global',
          ownerId: null,
          isActive: true,
        })),
        ...ENVIRONMENT_TAGS.map((value) => ({
          kind: OPTION_KINDS.ENVIRONMENT_TAG,
          value,
          label: DEFAULT_LABELS[value] || toLabel(value),
          scope: 'global',
          ownerId: null,
          isActive: true,
        }))
      );
    }

    if (existingDocTypeCount === 0) {
      toInsert.push(
        ...DEFAULT_DOCUMENT_TYPES.map((value) => ({
          kind: OPTION_KINDS.DOCUMENT_TYPE,
          value,
          label: DEFAULT_LABELS[value] || toLabel(value),
          scope: 'global',
          ownerId: null,
          isActive: true,
        }))
      );
    }

    if (toInsert.length > 0) {
      await WorkspaceOption.insertMany(toInsert, { ordered: false }).catch(() => {});
    }
    defaultsSeeded = true;
  } catch {
    // Retry on next request if database was temporarily unreachable
  }
};

export const listOptions = async ({ user, kind, activeOnly = true } = {}) => {
  await ensureDefaultWorkspaceOptions();

  const filter = {};
  if (kind) {
    if (!Object.values(OPTION_KINDS).includes(kind)) {
      throw badRequest('Invalid option kind.');
    }
    filter.kind = kind;
  }
  if (activeOnly) {
    filter.isActive = true;
  }

  if (user?.role === ROLES.ADMIN) {
    // Admins view all global + owner-specific options
  } else if (user?.role === ROLES.OWNER) {
    // Specific owner sees global options plus only their own custom options
    filter.$or = [{ scope: 'global' }, { ownerId: user._id }];
  } else {
    // Public/members see global options
    filter.scope = 'global';
  }

  return WorkspaceOption.find(filter)
    .populate('ownerId', 'name email')
    .sort({ scope: 1, kind: 1, label: 1 });
};

export const createOption = async ({ user, kind, label, value }) => {
  await ensureDefaultWorkspaceOptions();

  if (!Object.values(OPTION_KINDS).includes(kind)) {
    throw badRequest('Invalid option kind.');
  }

  const normalizedValue = toOptionValue(value || label);
  if (!normalizedValue || normalizedValue.length < 2) {
    throw badRequest('Provide a valid label (at least 2 alphanumeric characters).');
  }

  const isAdmin = user.role === ROLES.ADMIN;
  const scope = isAdmin ? 'global' : 'owner';
  const ownerId = isAdmin ? null : user._id;

  const existing = await WorkspaceOption.findOne({
    kind,
    value: normalizedValue,
    $or: isAdmin ? [{ ownerId: null }] : [{ ownerId: null }, { ownerId: user._id }],
  });
  if (existing) {
    throw conflict(
      existing.scope === 'global'
        ? `"${existing.label}" already exists globally.`
        : `You already created "${existing.label}".`,
      'OPTION_EXISTS'
    );
  }

  const option = await WorkspaceOption.create({
    kind,
    value: normalizedValue,
    label: label.trim(),
    scope,
    ownerId,
    isActive: true,
  });

  return option.populate('ownerId', 'name email');
};

const assertCanManage = (option, user) => {
  if (user.role === ROLES.ADMIN) return;
  if (option.scope !== 'owner' || String(option.ownerId) !== String(user._id)) {
    throw forbidden('You can only modify custom options you created.');
  }
};

export const updateOption = async ({ id, user, label }) => {
  const option = await WorkspaceOption.findById(id);
  if (!option) throw notFound('Option not found.');
  assertCanManage(option, user);

  option.label = label.trim();
  await option.save();
  return option.populate('ownerId', 'name email');
};

export const toggleOption = async ({ id, user, isActive }) => {
  const option = await WorkspaceOption.findById(id);
  if (!option) throw notFound('Option not found.');
  assertCanManage(option, user);

  option.isActive = isActive;
  await option.save();
  return option.populate('ownerId', 'name email');
};
