import { Amenity } from '../models/index.js';
import { conflict, notFound } from '../utils/AppError.js';
import { slugify } from '../utils/slug.js';

export const listAmenities = async ({ activeOnly = true, category } = {}) => {
  const filter = {};
  if (activeOnly) filter.isActive = true;
  if (category) filter.category = category;
  return Amenity.find(filter).sort({ category: 1, name: 1 });
};

export const createAmenity = async (payload) => {
  const slug = slugify(payload.name);
  const existing = await Amenity.findOne({ $or: [{ name: payload.name }, { slug }] });
  if (existing) {
    throw conflict('An amenity with this name already exists.', 'AMENITY_EXISTS');
  }
  return Amenity.create({ ...payload, slug });
};

export const updateAmenity = async (id, updates) => {
  const amenity = await Amenity.findById(id);
  if (!amenity) throw notFound('Amenity not found.');

  if (updates.name && updates.name !== amenity.name) {
    const slug = slugify(updates.name);
    const conflictDoc = await Amenity.findOne({ slug, _id: { $ne: id } });
    if (conflictDoc) throw conflict('Another amenity already uses that name.');
    amenity.name = updates.name;
    amenity.slug = slug;
  }
  if (updates.icon !== undefined) amenity.icon = updates.icon;
  if (updates.category !== undefined) amenity.category = updates.category;
  if (updates.description !== undefined) amenity.description = updates.description;

  await amenity.save();
  return amenity;
};

export const toggleAmenity = async (id, isActive) => {
  const amenity = await Amenity.findByIdAndUpdate(id, { isActive }, { new: true });
  if (!amenity) throw notFound('Amenity not found.');
  return amenity;
};
