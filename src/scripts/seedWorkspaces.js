import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { VERIFICATION_STATUS } from '../constants/index.js';
import {
  Amenity,
  SpaceOwnerProfile,
  Workspace,
  WorkspaceCategory,
} from '../models/index.js';

const SAMPLE_WORKSPACES = [
  {
    name: 'Indiranagar Innovation Loft',
    slug: 'indiranagar-innovation-loft',
    description:
      'Sunlit designer loft located steps from Indiranagar Metro on 100 Feet Road. Built for remote engineers, product designers, and early-stage founders who appreciate quiet ergonomic zones, dual-fiber redundancy, and specialty espresso on tap.',
    categorySlug: 'hot-desk',
    workspaceType: 'shared_desk',
    environmentTags: ['collaborative', 'networking', 'team_friendly'],
    address: {
      street: '742, 100 Feet Road, HAL 2nd Stage',
      landmark: 'Near Indiranagar Metro Station',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      postalCode: '560038',
    },
    coordinates: [77.6412, 12.9719],
    totalAreaSqFt: 2400,
    seatingCapacity: 32,
    pricing: { currency: 'INR', hourlyRate: 180, dailyRate: 850, monthlyRate: 11500, securityDeposit: 0, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'power-backup', 'air-conditioning', 'cafeteria', 'printing-facilities', 'security', 'cctv', 'reception'],
    image: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.8, count: 24, breakdown: { 1: 0, 2: 0, 3: 1, 4: 3, 5: 20 } },
    popularityScore: 95,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'Koramangala Startup Cabin Suite',
    slug: 'koramangala-startup-cabin-suite',
    description:
      'Lockable glass-walled private cabin ideal for 8–12 member startup teams. Includes whiteboard wall, dedicated VLAN internet, 24/7 biometric access, phone booths, and priority meeting room credits every month.',
    categorySlug: 'private-office',
    workspaceType: 'private_cabin',
    environmentTags: ['private', 'team_friendly', 'executive'],
    address: {
      street: '18, 80 Feet Road, 4th Block Koramangala',
      landmark: 'Opposite Sony World Signal',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      postalCode: '560034',
    },
    coordinates: [77.6245, 12.9352],
    totalAreaSqFt: 950,
    seatingCapacity: 12,
    pricing: { currency: 'INR', hourlyRate: 950, dailyRate: 5200, monthlyRate: 72000, securityDeposit: 25000, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'meeting-rooms', 'parking', 'power-backup', 'air-conditioning', 'security', 'cctv', 'pantry', '24-7-access'],
    image: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.9, count: 18, breakdown: { 1: 0, 2: 0, 3: 0, 4: 2, 5: 16 } },
    popularityScore: 98,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'BKC Executive Boardroom',
    slug: 'bkc-executive-boardroom',
    description:
      'Acoustically treated executive boardroom in Bandra Kurla Complex designed for investor pitches, leadership offsites, and client workshops. Equipped with 4K wireless projection, enterprise video conferencing, and concierge catering.',
    categorySlug: 'meeting-conference',
    workspaceType: 'conference_room',
    environmentTags: ['executive', 'private', 'quiet'],
    address: {
      street: 'Tower B, G Block, Bandra Kurla Complex',
      landmark: 'Near Jio World Centre',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      postalCode: '400051',
    },
    coordinates: [72.8697, 19.0653],
    totalAreaSqFt: 680,
    seatingCapacity: 16,
    pricing: { currency: 'INR', hourlyRate: 2200, dailyRate: 14000, monthlyRate: null, securityDeposit: 5000, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'meeting-rooms', 'parking', 'power-backup', 'air-conditioning', 'projectors', 'reception', 'security', 'cctv'],
    image: 'https://images.unsplash.com/photo-1517502884422-41eaead166d4?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.7, count: 14, breakdown: { 1: 0, 2: 0, 3: 1, 4: 2, 5: 11 } },
    popularityScore: 90,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'HITEC City Focus Desk Studio',
    slug: 'hitec-city-focus-desk-studio',
    description:
      'Calm, distraction-free dedicated desk bay tailored for software developers, analysts, and writers. Each desk features an ergonomic mesh chair, dual-socket power dock, lockable pedestal, and quiet-zone acoustics.',
    categorySlug: 'dedicated-desk',
    workspaceType: 'dedicated_desk',
    environmentTags: ['quiet', 'private'],
    address: {
      street: 'Plot 41, Madhapur Main Road, HITEC City',
      landmark: 'Near Cyber Towers',
      city: 'Hyderabad',
      state: 'Telangana',
      country: 'India',
      postalCode: '500081',
    },
    coordinates: [78.3808, 17.4486],
    totalAreaSqFt: 1650,
    seatingCapacity: 20,
    pricing: { currency: 'INR', hourlyRate: 240, dailyRate: 1100, monthlyRate: 14500, securityDeposit: 5000, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'power-backup', 'air-conditioning', 'parking', 'pantry', '24-7-access', 'cctv', 'printing-facilities'],
    image: 'https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.6, count: 19, breakdown: { 1: 0, 2: 1, 3: 1, 4: 4, 5: 13 } },
    popularityScore: 86,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'Baner Collaborative Meeting Hub',
    slug: 'baner-collaborative-meeting-hub',
    description:
      'Bright 8-seat sprint room in Pune’s Baner tech corridor ideal for product planning, client demos, and remote team check-ins. Comes with smart TV, whiteboard, unlimited coffee, and high-bandwidth symmetrical Wi-Fi.',
    categorySlug: 'meeting-conference',
    workspaceType: 'meeting_room',
    environmentTags: ['collaborative', 'team_friendly'],
    address: {
      street: 'Level 3, Panchshil Business Park, Baner Road',
      landmark: 'Near Balewadi High Street',
      city: 'Pune',
      state: 'Maharashtra',
      country: 'India',
      postalCode: '411045',
    },
    coordinates: [73.7868, 18.559],
    totalAreaSqFt: 420,
    seatingCapacity: 8,
    pricing: { currency: 'INR', hourlyRate: 650, dailyRate: 3900, monthlyRate: null, securityDeposit: 0, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'projectors', 'air-conditioning', 'power-backup', 'cafeteria', 'parking', 'reception'],
    image: 'https://images.unsplash.com/photo-1577412647305-991150c7d163?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.5, count: 11, breakdown: { 1: 0, 2: 0, 3: 1, 4: 4, 5: 6 } },
    popularityScore: 82,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'OMR Harbour Coworking Collective',
    slug: 'omr-harbour-coworking-collective',
    description:
      'Vibrant community-first coworking floor along Chennai’s IT Expressway with flexible hot desks, breakout lounges, founder meetups, cafeteria, and hassle-free covered parking.',
    categorySlug: 'hot-desk',
    workspaceType: 'shared_desk',
    environmentTags: ['collaborative', 'networking'],
    address: {
      street: '112, Rajiv Gandhi Salai (OMR), Thoraipakkam',
      landmark: 'Near Perungudi Toll Plaza',
      city: 'Chennai',
      state: 'Tamil Nadu',
      country: 'India',
      postalCode: '600097',
    },
    coordinates: [80.2335, 12.9369],
    totalAreaSqFt: 3100,
    seatingCapacity: 40,
    pricing: { currency: 'INR', hourlyRate: 150, dailyRate: 699, monthlyRate: 8999, securityDeposit: 0, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'parking', 'power-backup', 'air-conditioning', 'cafeteria', 'security', 'reception', 'pantry'],
    image: 'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.7, count: 22, breakdown: { 1: 0, 2: 0, 3: 2, 4: 3, 5: 17 } },
    popularityScore: 89,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'CyberHub Enterprise Suite',
    slug: 'cyberhub-enterprise-suite',
    description:
      'Premium enterprise-grade private suite at DLF Cyber City featuring soundproof meeting alcove, dedicated IT support desk, lounge access, and direct proximity to Rapid Metro.',
    categorySlug: 'private-office',
    workspaceType: 'private_cabin',
    environmentTags: ['executive', 'private', 'team_friendly'],
    address: {
      street: 'Building 10, Tower C, DLF Cyber City',
      landmark: 'Near CyberHub Courtyard',
      city: 'Gurugram',
      state: 'Haryana',
      country: 'India',
      postalCode: '122002',
    },
    coordinates: [77.0895, 28.4946],
    totalAreaSqFt: 1400,
    seatingCapacity: 18,
    pricing: { currency: 'INR', hourlyRate: 1400, dailyRate: 8500, monthlyRate: 118000, securityDeposit: 40000, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'meeting-rooms', 'parking', 'power-backup', 'air-conditioning', 'security', 'cctv', 'reception', 'cafeteria', '24-7-access'],
    image: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.8, count: 16, breakdown: { 1: 0, 2: 0, 3: 0, 4: 3, 5: 13 } },
    popularityScore: 93,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'Connaught Place Virtual Business Address',
    slug: 'connaught-place-virtual-office',
    description:
      'Prestigious central Delhi business address suitable for GST/company registration, courier handling, dedicated reception call forwarding, and discounted access to on-demand client meeting rooms.',
    categorySlug: 'virtual-office',
    workspaceType: 'virtual_office',
    environmentTags: ['executive', 'quiet'],
    address: {
      street: 'M-42, Outer Circle, Connaught Place',
      landmark: 'Near Rajiv Chowk Metro Gate 4',
      city: 'New Delhi',
      state: 'Delhi',
      country: 'India',
      postalCode: '110001',
    },
    coordinates: [77.2195, 28.6328],
    totalAreaSqFt: 250,
    seatingCapacity: 4,
    pricing: { currency: 'INR', hourlyRate: 300, dailyRate: 1200, monthlyRate: 3500, securityDeposit: 0, taxPercent: 18 },
    amenitySlugs: ['reception', 'high-speed-wifi', 'printing-facilities', 'meeting-rooms', 'security'],
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 4.4, count: 9, breakdown: { 1: 0, 2: 0, 3: 1, 4: 3, 5: 5 } },
    popularityScore: 76,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    isPublished: true,
  },
  {
    name: 'Infopark Waterfront Studio',
    slug: 'infopark-waterfront-studio',
    description:
      'Modern boutique workspace in Kochi Infopark offering scenic views, dedicated desks for remote tech teams, rapid fiber internet, and a quiet rooftop pantry.',
    categorySlug: 'dedicated-desk',
    workspaceType: 'dedicated_desk',
    environmentTags: ['quiet', 'collaborative'],
    address: {
      street: 'Phase 2 Campus, Kakkanad, Infopark',
      landmark: 'Near Carnival Infopark',
      city: 'Kochi',
      state: 'Kerala',
      country: 'India',
      postalCode: '682042',
    },
    coordinates: [76.3612, 10.01],
    totalAreaSqFt: 1100,
    seatingCapacity: 14,
    pricing: { currency: 'INR', hourlyRate: 210, dailyRate: 950, monthlyRate: 12000, securityDeposit: 3000, taxPercent: 18 },
    amenitySlugs: ['high-speed-wifi', 'power-backup', 'air-conditioning', 'pantry', 'parking', 'security'],
    image: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
    ratingSummary: { average: 0, count: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
    popularityScore: 60,
    verificationStatus: VERIFICATION_STATUS.PENDING,
    isPublished: false,
  },
];

const seedWorkspaces = async () => {
  await connectDatabase();

  const ownerProfile =
    (await SpaceOwnerProfile.findOne({ verificationStatus: VERIFICATION_STATUS.APPROVED })) ||
    (await SpaceOwnerProfile.findOne());

  if (!ownerProfile) {
    logger.error('No SpaceOwnerProfile found. Register an owner account first.');
    await disconnectDatabase();
    process.exit(1);
  }

  const categories = await WorkspaceCategory.find();
  const categoryMap = new Map(categories.map((c) => [c.slug, c._id]));

  const amenities = await Amenity.find();
  const amenityMap = new Map(amenities.map((a) => [a.slug, a._id]));

  let inserted = 0;
  let updated = 0;

  for (const item of SAMPLE_WORKSPACES) {
    const categoryId = categoryMap.get(item.categorySlug) || categories[0]?._id;
    const amenityIds = item.amenitySlugs.map((slug) => amenityMap.get(slug)).filter(Boolean);

    const doc = {
      ownerId: ownerProfile.userId,
      ownerProfileId: ownerProfile._id,
      name: item.name,
      slug: item.slug,
      description: item.description,
      categoryId,
      workspaceType: item.workspaceType,
      environmentTags: item.environmentTags,
      address: item.address,
      location: {
        address: item.address.street,
        locality: item.address.landmark || item.address.city,
        city: item.address.city,
        state: item.address.state,
        country: item.address.country,
        postalCode: item.address.postalCode,
        coordinates: {
          type: 'Point',
          coordinates: item.coordinates,
        },
      },
      totalAreaSqFt: item.totalAreaSqFt,
      seatingCapacity: item.seatingCapacity,
      pricing: item.pricing,
      amenities: amenityIds,
      images: [
        {
          url: item.image,
          publicId: `seed/${item.slug}`,
          caption: item.name,
          isPrimary: true,
          order: 0,
        },
      ],
      bookingPolicy: {
        instantBook: false,
        cancellationWindowHours: 24,
        minBookingHours: 1,
        maxBookingDays: 30,
      },
      availabilityStatus: 'available',
      verificationStatus: item.verificationStatus,
      isPublished: item.isPublished,
      isDeleted: false,
      ratingSummary: item.ratingSummary,
      popularityScore: item.popularityScore,
    };

    const exists = await Workspace.exists({ slug: item.slug });
    if (exists) {
      updated += 1;
    } else {
      await Workspace.create(doc);
      inserted += 1;
    }
  }

  logger.info('Sample workspaces seeded.', {
    owner: ownerProfile.businessName,
    inserted,
    alreadyExisted: updated,
    totalInDb: await Workspace.countDocuments({ isDeleted: false }),
  });

  await disconnectDatabase();
};

seedWorkspaces().catch(async (err) => {
  logger.error('Workspace seed failed.', { message: err.message });
  await disconnectDatabase();
  process.exit(1);
});
