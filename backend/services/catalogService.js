import {
  Destination,
  Package,
  Hotel,
  LocalGuide,
  Offer,
  Wishlist,
} from '../config/database.js';

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listDestinations = async ({ region = 'all', search = '' } = {}) => {
  const query = { isActive: true };
  if (region === 'india' || region === 'international') {
    query.region = region;
  }
  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [{ name: rx }, { country: rx }];
  }

  const [destinations, counts] = await Promise.all([
    Destination.find(query).sort({ displayOrder: 1, legacyId: 1 }).lean(),
    Package.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$destinationSlug', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id || '').toLowerCase(), c.count]));

  return destinations.map((d) => ({
    id: d.legacyId || String(d._id),
    name: d.name,
    slug: d.slug,
    country: d.country,
    region: d.region,
    state_or_province: d.stateOrProvince,
    short_tagline: d.shortTagline,
    description: d.description,
    image_url: d.imageUrl,
    is_featured: d.isFeatured,
    display_order: d.displayOrder,
    trip_count: countMap.get(String(d.slug || '').toLowerCase()) || 0,
  }));
};

export const listTourPackages = async ({
  destination = '',
  duration = '',
  search = '',
  userId = null,
} = {}) => {
  const query = { isActive: true };

  if (destination && destination.trim()) {
    const clean = destination.trim();
    const rx = new RegExp(escapeRegex(clean), 'i');
    query.$or = [{ destinationName: rx }, { destinationSlug: clean.toLowerCase() }];
  }

  if (duration && Number(duration) > 0) {
    query['duration.days'] = Number(duration);
  }

  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    query.$and = [{ $or: [{ title: rx }, { destinationName: rx }] }];
  }

  const rows = await Package.find(query)
    .sort({ isTrending: -1, trendingOrder: 1, legacyId: 1 })
    .lean();

  let wishlistedSet = new Set();
  if (userId && rows.length) {
    const wl = await Wishlist.find({
      userId,
      packageKey: { $in: rows.map((p) => p.packageId) },
    })
      .select('packageKey')
      .lean();
    wishlistedSet = new Set(wl.map((w) => w.packageKey));
  }

  return rows.map((pkg) => ({
    id: pkg.legacyId || pkg.packageId || String(pkg._id),
    packageId: pkg.packageId,
    title: pkg.title,
    slug: pkg.slug,
    subtitle: pkg.subtitle,
    description: pkg.description,
    region: pkg.region,
    trip_style: pkg.tripStyle,
    duration_days: pkg.duration?.days,
    duration_nights: pkg.duration?.nights,
    duration_label: pkg.duration?.label,
    base_price: pkg.pricing?.adultPrice,
    currency: pkg.pricing?.currency || 'INR',
    hero_image_url: pkg.heroImageUrl,
    is_trending: pkg.isTrending,
    trending_order: pkg.trendingOrder,
    destination_name: pkg.destinationName,
    destination_slug: pkg.destinationSlug,
    country: pkg.country,
    inclusions: (pkg.inclusions || []).filter((i) => i.isIncluded !== false),
    isWishlisted: wishlistedSet.has(pkg.packageId),
  }));
};

export const listHotels = async ({ region = 'all', minRating = 0 } = {}) => {
  const query = { isActive: true };
  if (region === 'india' || region === 'international') {
    query.region = region;
  }
  if (minRating && Number(minRating) > 0) {
    query.starRating = { $gte: Number(minRating) };
  }

  const rows = await Hotel.find(query).sort({ starRating: -1, legacyId: 1 }).lean();
  return rows.map((h) => ({
    id: h.legacyId || String(h._id),
    name: h.name,
    slug: h.slug,
    star_rating: h.starRating,
    address: h.address,
    image_url: h.imageUrl,
    is_verified: h.isVerified,
    destination_name: h.destinationName,
    country: h.country,
    region: h.region,
  }));
};

export const listLocalGuides = async ({
  region = 'all',
  language = '',
  specialty = '',
  minRating = 0,
} = {}) => {
  const query = { isActive: true };
  if (region === 'india' || region === 'international') {
    query.region = region;
  }
  if (language && language.trim()) {
    query.languages = new RegExp(escapeRegex(language.trim()), 'i');
  }
  if (specialty && specialty.trim()) {
    query.specialty = new RegExp(escapeRegex(specialty.trim()), 'i');
  }
  if (minRating && Number(minRating) > 0) {
    query.rating = { $gte: Number(minRating) };
  }

  const rows = await LocalGuide.find(query).sort({ rating: -1, legacyId: 1 }).lean();
  return rows.map((lg) => ({
    id: lg.legacyId || String(lg._id),
    full_name: lg.fullName,
    languages: lg.languages,
    specialties: lg.specialty,
    daily_rate: lg.pricePerDay,
    rating: lg.rating,
    avatar_url: lg.avatarUrl,
    is_verified: lg.isVerified,
    city: lg.destinationName,
    country: lg.country,
    region: lg.region,
  }));
};

export const listOffers = async ({ sort = 'discount' } = {}) => {
  const sortOrder = sort === 'expiry' ? { validTo: 1 } : { discountValue: -1 };
  const rows = await Offer.find({ isActive: true }).sort(sortOrder).lean();
  return rows.map((o) => ({
    id: o.legacyId || String(o._id),
    title: o.title,
    promo_code: o.code,
    discount_type: o.discountType,
    discount_value: o.discountValue,
    max_discount: o.maxDiscount,
    subtitle: o.description,
    valid_from: o.validFrom,
    valid_until: o.validTo,
    is_active: o.isActive,
  }));
};

export default {
  listDestinations,
  listTourPackages,
  listHotels,
  listLocalGuides,
  listOffers,
};
