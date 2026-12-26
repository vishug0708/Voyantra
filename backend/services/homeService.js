import mongoose, {
  Destination,
  Package,
  Offer,
  TravelCategory,
  Wishlist,
} from '../config/database.js';

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ACTIVE_MATCH = {
  $or: [{ isActive: true }, { is_active: 1 }, { is_active: true }],
};

const getRawCollection = (name) => mongoose.connection?.db?.collection(name) || null;

const findFromModelOrRaw = async (Model, rawCollectionName, filter = {}, sort = {}, limit = 0) => {
  const modelCount = await Model.estimatedDocumentCount().catch(() => 0);
  if (modelCount > 0) {
    let q = Model.find(filter);
    if (Object.keys(sort).length) q = q.sort(sort);
    if (limit > 0) q = q.limit(limit);
    return q.lean();
  }

  const rawCol = getRawCollection(rawCollectionName);
  if (!rawCol) return [];
  let cursor = rawCol.find(filter);
  if (Object.keys(sort).length) cursor = cursor.sort(sort);
  if (limit > 0) cursor = cursor.limit(limit);
  return cursor.toArray();
};

const enrichPackages = async (packages, userId = null) => {
  if (!packages.length) return [];

  const numericDestIds = Array.from(
    new Set(packages.map((p) => p.destination_id ?? p.legacyDestinationId).filter((v) => v !== null && v !== undefined))
  );
  const destMap = new Map();
  if (numericDestIds.length) {
    const destDocs = await findFromModelOrRaw(Destination, 'destinations', {
      $or: [{ id: { $in: numericDestIds } }, { legacyId: { $in: numericDestIds } }],
    });
    for (const d of destDocs) {
      const key = d.id ?? d.legacyId;
      if (key !== undefined && key !== null) destMap.set(Number(key), d);
    }
  }

  const numericPkgIds = packages.map((p) => p.id ?? p.legacyId).filter((v) => v !== null && v !== undefined);
  const incMap = new Map();
  const rawIncCol = getRawCollection('package_inclusions');
  if (rawIncCol && numericPkgIds.length) {
    const incRows = await rawIncCol
      .find({
        package_id: { $in: numericPkgIds },
        $or: [{ is_included: 1 }, { is_included: true }, { isIncluded: true }],
      })
      .toArray();
    for (const inc of incRows) {
      const pid = Number(inc.package_id);
      if (!incMap.has(pid)) incMap.set(pid, []);
      incMap.get(pid).push({
        inclusion_type: inc.inclusion_type || inc.inclusionType || 'other',
        label: inc.label,
        details: inc.details || null,
      });
    }
  }

  let wishlistedKeys = new Set();
  if (userId) {
    const keys = packages.flatMap((p) => [
      String(p.packageId || ''),
      String(p.id || ''),
      String(p.legacyId || ''),
    ]).filter(Boolean);
    const wl = await Wishlist.find({ userId, packageKey: { $in: keys } })
      .select('packageKey')
      .lean()
      .catch(() => []);
    wishlistedKeys = new Set(wl.map((w) => String(w.packageKey)));
  }

  return packages.map((pkg) => {
    const numId = pkg.id ?? pkg.legacyId;
    const destObj = destMap.get(Number(pkg.destination_id ?? pkg.legacyDestinationId));
    const embeddedInc = Array.isArray(pkg.inclusions)
      ? pkg.inclusions.filter((i) => i.isIncluded !== false && i.is_included !== 0)
      : [];
    const joinedInc = numId !== undefined ? incMap.get(Number(numId)) || [] : [];
    const inclusions = embeddedInc.length ? embeddedInc : joinedInc;
    const idVal = pkg.legacyId ?? pkg.id ?? pkg.packageId ?? String(pkg._id);

    return {
      id: idVal,
      packageId: pkg.packageId || pkg.slug || String(idVal),
      title: pkg.title,
      slug: pkg.slug,
      subtitle: pkg.subtitle || null,
      description: pkg.description || null,
      region: pkg.region || destObj?.region || 'india',
      trip_style: pkg.tripStyle || pkg.trip_style || 'Adventure',
      duration_days: Number(pkg.duration?.days ?? pkg.duration_days ?? 1),
      duration_nights: Number(pkg.duration?.nights ?? pkg.duration_nights ?? 0),
      duration_label: pkg.duration?.label || pkg.duration_label || '',
      base_price: Number(pkg.pricing?.adultPrice ?? pkg.base_price ?? 0),
      currency: pkg.pricing?.currency || pkg.currency || 'INR',
      hero_image_url: pkg.heroImageUrl || pkg.hero_image_url || null,
      destination_name: pkg.destinationName || pkg.destination_name || destObj?.name || '',
      destination_slug: pkg.destinationSlug || pkg.destination_slug || destObj?.slug || '',
      country: pkg.country || destObj?.country || 'India',
      rating: Number(pkg.rating || 4.8),
      reviews_count: Number(pkg.reviewCount ?? pkg.reviews_count ?? 0),
      inclusions,
      isWishlisted:
        wishlistedKeys.has(String(pkg.packageId || '')) ||
        wishlistedKeys.has(String(idVal)),
    };
  });
};

export const getHomeData = async (userId = null) => {
  const [categoriesRaw, trendingRaw, featuredDestinationsRaw, offersRaw] = await Promise.all([
    findFromModelOrRaw(TravelCategory, 'travel_categories', ACTIVE_MATCH, { displayOrder: 1, display_order: 1 }, 6),
    findFromModelOrRaw(
      Package,
      'tour_packages',
      { $and: [ACTIVE_MATCH, { $or: [{ isTrending: true }, { is_trending: 1 }, { is_trending: true }] }] },
      { trendingOrder: 1, trending_order: 1, legacyId: 1, id: 1 },
      3
    ),
    findFromModelOrRaw(
      Destination,
      'destinations',
      { $and: [ACTIVE_MATCH, { $or: [{ isFeatured: true }, { is_featured: 1 }, { is_featured: true }] }] },
      { displayOrder: 1, display_order: 1 },
      5
    ),
    findFromModelOrRaw(Offer, 'offers', ACTIVE_MATCH, { createdAt: -1, id: -1 }, 1),
  ]);

  const trendingPackages = await enrichPackages(trendingRaw, userId);
  const activeOfferRaw = offersRaw[0] || null;

  return {
    hero: {
      headlineLine1: 'Your Journey,',
      headlineLine2: 'Your Way.',
      subtitle: 'Discover India and beyond.',
      locationLabel: 'Alleppey, Kerala',
      imageUrl: '/images/hero-kerala.jpg',
    },
    categories: categoriesRaw.map((c) => ({
      id: c.legacyId ?? c.id ?? String(c._id),
      name: c.name,
      slug: c.slug,
      icon_key: c.iconKey || c.icon_key,
      bg_color: c.bgColor || c.bg_color || null,
      description: c.description || null,
    })),
    trendingPackages,
    featuredDestinations: featuredDestinationsRaw.map((d) => ({
      id: d.legacyId ?? d.id ?? String(d._id),
      name: d.name,
      slug: d.slug,
      country: d.country,
      region: d.region,
      short_tagline: d.shortTagline || d.short_tagline || null,
      image_url: d.imageUrl || d.image_url || null,
      display_order: d.displayOrder ?? d.display_order ?? 0,
    })),
    activeOffer: activeOfferRaw
      ? {
          id: activeOfferRaw.legacyId ?? activeOfferRaw.id ?? String(activeOfferRaw._id),
          title: activeOfferRaw.title,
          promo_code: activeOfferRaw.code || activeOfferRaw.promo_code,
          discount_type: activeOfferRaw.discountType || activeOfferRaw.discount_type,
          discount_value: activeOfferRaw.discountValue ?? activeOfferRaw.discount_value,
          max_discount: activeOfferRaw.maxDiscount ?? activeOfferRaw.max_discount,
          valid_from: activeOfferRaw.validFrom || activeOfferRaw.valid_from,
          valid_until: activeOfferRaw.validTo || activeOfferRaw.valid_until,
        }
      : null,
  };
};

export const getTrendingPackages = async ({ region = 'all', userId = null } = {}) => {
  const normalizedRegion = String(region || 'all').toLowerCase();
  const filter = { ...ACTIVE_MATCH };
  if (normalizedRegion === 'india' || normalizedRegion === 'international') {
    filter.region = normalizedRegion;
  }

  const rows = await findFromModelOrRaw(
    Package,
    'tour_packages',
    filter,
    { isTrending: -1, is_trending: -1, trendingOrder: 1, trending_order: 1, legacyId: 1, id: 1 },
    3
  );

  return enrichPackages(rows, userId);
};

export const getDestinationSuggestions = async (q = '') => {
  const clean = String(q || '').trim();
  const filter = clean
    ? {
        $and: [
          ACTIVE_MATCH,
          {
            $or: [
              { name: new RegExp(escapeRegex(clean), 'i') },
              { country: new RegExp(escapeRegex(clean), 'i') },
              { slug: new RegExp(escapeRegex(clean), 'i') },
            ],
          },
        ],
      }
    : ACTIVE_MATCH;

  const rows = await findFromModelOrRaw(
    Destination,
    'destinations',
    filter,
    { displayOrder: 1, display_order: 1, id: 1 },
    12
  );

  return rows.map((d) => ({
    id: d.legacyId ?? d.id ?? String(d._id),
    name: d.name,
    slug: d.slug,
    country: d.country,
    region: d.region,
    image_url: d.imageUrl || d.image_url || null,
  }));
};

export const searchPackages = async ({
  destination = '',
  tripStyle = '',
  category = '',
  region = '',
  days = '',
  userId = null,
} = {}) => {
  const andConditions = [ACTIVE_MATCH];

  if (region && ['india', 'international'].includes(String(region).toLowerCase())) {
    andConditions.push({ region: String(region).toLowerCase() });
  }

  if (days && Number(days) > 0) {
    const numDays = Number(days);
    andConditions.push({
      $or: [{ 'duration.days': numDays }, { duration_days: numDays }],
    });
  }

  if (tripStyle && !/^any(\s+style)?$/i.test(String(tripStyle).trim())) {
    const styleRx = new RegExp(escapeRegex(String(tripStyle).trim()), 'i');
    // Match style if present, without hiding destination results if style is a preference on TripResults
    andConditions.push({
      $or: [{ tripStyle: styleRx }, { trip_style: styleRx }, { themes: styleRx }],
    });
  }

  if (destination && String(destination).trim()) {
    const cleanDest = String(destination).trim();
    const destRx = new RegExp(escapeRegex(cleanDest), 'i');

    const matchingDests = await findFromModelOrRaw(Destination, 'destinations', {
      $or: [{ name: destRx }, { slug: cleanDest.toLowerCase() }, { country: destRx }],
    });
    const destObjIds = matchingDests.map((d) => d._id).filter(Boolean);
    const destNumericIds = matchingDests
      .map((d) => d.id ?? d.legacyId)
      .filter((v) => v !== undefined && v !== null);

    andConditions.push({
      $or: [
        { destinationName: destRx },
        { destination_name: destRx },
        { destinationSlug: cleanDest.toLowerCase() },
        { destination_slug: cleanDest.toLowerCase() },
        { title: destRx },
        ...(destObjIds.length ? [{ destinationId: { $in: destObjIds } }] : []),
        ...(destNumericIds.length
          ? [{ destination_id: { $in: destNumericIds } }, { legacyDestinationId: { $in: destNumericIds } }]
          : []),
      ],
    });
  }

  if (category && String(category).trim()) {
    const catRx = new RegExp(escapeRegex(String(category).trim()), 'i');
    andConditions.push({
      $or: [{ tripStyle: catRx }, { trip_style: catRx }, { themes: catRx }],
    });
  }

  const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const rows = await findFromModelOrRaw(
    Package,
    'tour_packages',
    filter,
    { isTrending: -1, is_trending: -1, trendingOrder: 1, trending_order: 1, legacyId: 1, id: 1 },
    50
  );

  return enrichPackages(rows, userId);
};

export default {
  getHomeData,
  getTrendingPackages,
  getDestinationSuggestions,
  searchPackages,
};
