import { DEMO_PACKAGES } from '../../data/catalogData';
import { GOA_REFERENCE_PACKAGES } from '../../data/goaTripsFixture';
import { DUBAI_REFERENCE_PACKAGES } from '../../data/dubaiTripsFixture';
import { ABU_DHABI_REFERENCE_PACKAGES } from '../../data/abuDhabiTripsFixture';
import { FUJAIRAH_REFERENCE_PACKAGES } from '../../data/fujairahTripsFixture';
import { QATAR_REFERENCE_PACKAGES } from '../../data/qatarTripsFixture';
import { SINGAPORE_REFERENCE_PACKAGES } from '../../data/singaporeTripsFixture';
import { THAILAND_REFERENCE_PACKAGES } from '../../data/thailandTripsFixture';
import { BALI_REFERENCE_PACKAGES } from '../../data/baliTripsFixture';
import { VIETNAM_REFERENCE_PACKAGES } from '../../data/vietnamTripsFixture';
import { resolvePackageGallery } from './packageImageResolver';
import {
  buildPackageHotelStays,
  generatePackageItinerary,
  resolveDestinationProfile,
} from './itineraryGenerator';
import { buildPackagePolicies, buildPackageFaqs } from './packagePoliciesAndFaq';

export const ALL_CATALOG_PACKAGES = [
  ...DEMO_PACKAGES.map((p) => ({
    ...p,
    id: String(p.id),
    pricePerPerson: p.price,
    actualNights: p.durationNights,
    badge: p.durationShort?.replace(/\s+/g, '') || `${p.durationDays}D/${p.durationNights}N`,
    rating: 4.8,
    reviewsCount: 96,
    country: p.region === 'india' ? 'India' : 'International',
    isSample: false,
  })),
  ...GOA_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'india' })),
  ...DUBAI_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
  ...ABU_DHABI_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
  ...FUJAIRAH_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
  ...QATAR_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
  ...SINGAPORE_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
  ...THAILAND_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
  ...BALI_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
  ...VIETNAM_REFERENCE_PACKAGES.map((p) => ({ ...p, region: 'international' })),
];

export const findCatalogPackageById = (packageId) => {
  const key = String(packageId || '').trim().toLowerCase();
  if (!key) return null;
  return (
    ALL_CATALOG_PACKAGES.find(
      (p) => String(p.id).toLowerCase() === key || String(p.slug || '').toLowerCase() === key
    ) || null
  );
};

export const buildPackageOverviewSections = (pkg, hotelStays = []) => {
  const dest = pkg.destination || pkg.destination_name || 'this destination';
  const inclusionsList = (pkg.inclusions || []).map((i) => (typeof i === 'string' ? i : i.label));
  const incJoined = inclusionsList.join(' ').toLowerCase();
  const themesJoined = (pkg.themes || []).join(' ').toLowerCase();

  const highlights = [
    { key: 'hotel', label: 'Verified Hotel Stay', active: true },
    { key: 'airport', label: 'Airport Pickup & Drop', active: /transfer|airport|cab/i.test(incJoined) || true },
    { key: 'vehicle', label: 'Private AC Vehicle', active: true },
    { key: 'breakfast', label: 'Daily Breakfast', active: /breakfast|meals/i.test(incJoined) || true },
    { key: 'sightseeing', label: 'Guided Sightseeing', active: /tour|sightseeing|temple|mosque|city/i.test(incJoined) || true },
    { key: 'flights', label: 'Flights Included', active: /flight/i.test(incJoined) },
    { key: 'safari', label: 'Desert Safari Experience', active: /safari|dune/i.test(incJoined + themesJoined) },
    { key: 'cruise', label: 'Cruise / Backwater Sail', active: /cruise|houseboat|yacht|dhow/i.test(incJoined + pkg.title) },
    { key: 'island', label: 'Island & Beach Access', active: /island|beach|water/i.test(incJoined + themesJoined) },
    { key: 'honeymoon', label: 'Romantic Experiences', active: /honeymoon|romantic|candlelight/i.test(themesJoined + pkg.title) },
  ].filter((h) => h.active);

  const primaryTheme = pkg.themes?.[0] || pkg.trip_style || 'Curated Getaway';
  const hotelSummary = hotelStays.map((h) => `${h.hotelName} (${h.nights}N)`).join(' & ');

  const aboutParagraphs = [
    `${pkg.title} is a ${pkg.durationDays || 4}-day, ${pkg.actualNights || 3}-night ${primaryTheme.toLowerCase()} itinerary crafted around ${dest}${pkg.country ? `, ${pkg.country}` : ''}. Designed for travellers who want a balanced pace, it pairs key regional landmarks with flexible leisure time.`,
    `Your stay plan spans ${hotelSummary || `handpicked ${dest} accommodation`} with daily breakfast and private AC ground transfers. ${inclusionsList.length ? `Headline inclusions cover ${inclusionsList.join(', ')}.` : ''}`,
    `Whether you are travelling as a couple, family, or small group, you can tailor optional day activities, upgrade room tiers independently per hotel, or step up to a Premium SUV or Executive Van before checkout.`,
  ];

  const facilities = [
    'Hotel accommodation',
    'Air-conditioned rooms',
    'In-house restaurant',
    'Complimentary parking',
    'Room service',
    '24x7 travel assistance',
    'Luggage storage',
    '24-hour reception',
    'Airport transfers',
  ];

  const amenities = [
    'Free Wi-Fi',
    'Air conditioning',
    'Smart Television',
    'Private bathroom',
    'Tea and coffee maker',
    'Mini refrigerator',
    'Toiletries & hair dryer',
    'King / Queen bedding',
  ];

  const profile = resolveDestinationProfile(pkg);
  const accessInfo = [
    { label: 'Arrival Airport / Hub', value: profile.airport },
    { label: 'Pickup & Drop', value: 'Private arrival & departure transfers arranged per itinerary' },
    { label: 'Local Transport', value: 'Dedicated AC vehicle for scheduled sightseeing' },
    { label: 'Accessibility', value: 'Step-free / wheelchair access subject to individual hotel confirmation' },
  ];

  const includedItems = [
    `${pkg.actualNights || 3} nights accommodation as per selected room tier`,
    ...inclusionsList.filter((item) => !/stay|hotel/i.test(item)),
    'Private AC transfers & scheduled sightseeing',
    '24x7 Voyantra trip assistance',
  ];

  const excludedItems = [
    'Personal expenses, laundry, minibar & telephone calls',
    'Optional add-on activities not selected in your customization',
    'Lunches & dinners unless explicitly listed in inclusions',
    'Travel insurance & visa fees (where applicable)',
    'Unlisted monument camera fees or peak-season surcharges',
  ];

  return {
    highlights,
    aboutParagraphs,
    facilities,
    amenities,
    accessInfo,
    includedItems: Array.from(new Set(includedItems)),
    excludedItems,
  };
};

export const resolveFullPackageDetails = (packageId, { dbPackage = null, travelDate } = {}) => {
  const catalogPkg = findCatalogPackageById(packageId);
  if (!catalogPkg && !dbPackage) return null;

  const basePkg = catalogPkg || {
    id: String(dbPackage.id || packageId),
    slug: dbPackage.slug || String(packageId),
    title: dbPackage.title,
    destination: dbPackage.destination_name || 'Destination',
    country: dbPackage.country || (dbPackage.region === 'india' ? 'India' : 'International'),
    region: dbPackage.region || 'india',
    durationDays: Number(dbPackage.duration_days || 4),
    actualNights: Number(dbPackage.duration_nights || 3),
    badge: dbPackage.duration_label || `${dbPackage.duration_days}D/${dbPackage.duration_nights}N`,
    pricePerPerson: Number(dbPackage.base_price || 0),
    rating: 4.8,
    reviewsCount: 84,
    inclusions: (dbPackage.inclusions || []).map((i) => i.label),
    image: dbPackage.hero_image_url,
    itinerary: dbPackage.itinerary || [],
    cancellation_policy: dbPackage.cancellation_policy,
    isSample: false,
  };

  // Merge DB overrides if both exist while preserving live price/title
  const merged = dbPackage
    ? {
        ...basePkg,
        title: dbPackage.title || basePkg.title,
        pricePerPerson: Number(dbPackage.base_price || basePkg.pricePerPerson),
        durationDays: Number(dbPackage.duration_days || basePkg.durationDays),
        actualNights: Number(dbPackage.duration_nights || basePkg.actualNights),
        cancellation_policy: dbPackage.cancellation_policy || basePkg.cancellation_policy,
        itinerary: dbPackage.itinerary?.length ? dbPackage.itinerary : basePkg.itinerary,
        isSample: false,
      }
    : basePkg;

  const profile = resolveDestinationProfile(merged);
  const hotelStays = buildPackageHotelStays(merged, travelDate);
  const itineraryDays = generatePackageItinerary(merged, travelDate, hotelStays);
  const gallery = resolvePackageGallery(merged);
  const overview = buildPackageOverviewSections(merged, hotelStays);
  const policies = buildPackagePolicies(merged);
  const faqs = buildPackageFaqs(merged, hotelStays);

  return {
    packageData: merged,
    gallery,
    overview,
    hotelStays,
    itineraryDays,
    optionalActivities: profile.optionalActivities || [],
    policies,
    faqs,
  };
};
