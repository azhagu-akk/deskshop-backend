import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { Amenity, PlatformSetting, WorkspaceCategory } from '../models/index.js';

const defaultCategories = [
  {
    name: 'Private Office',
    slug: 'private-office',
    description: 'Enclosed lockable suites for startups and growing teams.',
    icon: 'Lock',
  },
  {
    name: 'Hot Desk',
    slug: 'hot-desk',
    description: 'Flexible shared seating in collaborative open areas.',
    icon: 'Users',
  },
  {
    name: 'Dedicated Desk',
    slug: 'dedicated-desk',
    description: 'Your reserved personal workstation in a shared studio.',
    icon: 'Monitor',
  },
  {
    name: 'Meeting & Conference',
    slug: 'meeting-conference',
    description: 'On-demand presentation rooms equipped for client calls.',
    icon: 'Presentation',
  },
  {
    name: 'Virtual Office',
    slug: 'virtual-office',
    description: 'Business address registration and mail handling services.',
    icon: 'Globe',
  },
];

const defaultAmenities = [
  { name: 'High-Speed Wi-Fi', slug: 'high-speed-wifi', icon: 'Wifi', category: 'connectivity' },
  { name: 'Meeting Rooms', slug: 'meeting-rooms', icon: 'Presentation', category: 'facility' },
  { name: 'Parking', slug: 'parking', icon: 'Car', category: 'facility' },
  { name: 'Power Backup', slug: 'power-backup', icon: 'Zap', category: 'facility' },
  { name: 'Air Conditioning', slug: 'air-conditioning', icon: 'Wind', category: 'comfort' },
  { name: 'Cafeteria', slug: 'cafeteria', icon: 'Coffee', category: 'food_beverage' },
  { name: 'Security', slug: 'security', icon: 'ShieldCheck', category: 'security' },
  { name: 'CCTV', slug: 'cctv', icon: 'Video', category: 'security' },
  { name: 'Reception', slug: 'reception', icon: 'ConciergeBell', category: 'facility' },
  { name: 'Printing Facilities', slug: 'printing-facilities', icon: 'Printer', category: 'facility' },
  { name: 'Projectors', slug: 'projectors', icon: 'Projector', category: 'connectivity' },
  { name: 'Pantry', slug: 'pantry', icon: 'Utensils', category: 'food_beverage' },
  { name: '24/7 Access', slug: '24-7-access', icon: 'Clock', category: 'access' },
];

const seed = async () => {
  await connectDatabase();

  for (const cat of defaultCategories) {
    await WorkspaceCategory.updateOne(
      { slug: cat.slug },
      { $setOnInsert: cat },
      { upsert: true }
    );
  }

  for (const amenity of defaultAmenities) {
    await Amenity.updateOne(
      { slug: amenity.slug },
      { $setOnInsert: amenity },
      { upsert: true }
    );
  }

  await PlatformSetting.updateOne(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        defaultCurrency: 'INR',
        instantBookDefault: false,
        smsNotificationsEnabled: false,
      },
    },
    { upsert: true }
  );

  logger.info('Database seeded successfully (categories, amenities, global settings).');
  await disconnectDatabase();
};

seed().catch(async (err) => {
  logger.error('Seed script failed.', { message: err.message });
  await disconnectDatabase();
  process.exit(1);
});
