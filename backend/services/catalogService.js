import mongoose, {
  Destination,
  Package,
  Hotel,
  LocalGuide,
  Offer,
  Wishlist,
} from '../config/database.js';

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ACTIVE_MATCH = {
  $or: [{ isActive: true }, { is_active: 1 }, { is_active: true }],
};

const getRawCollection = (name) => mongoose.connection?.db?.collection(name) || null;

const findFromModelOrRaw = async (Model, rawCollectionName, filter = {}, sort = {}) => {
  const modelCount = await Model.estimatedDocumentCount().catch(() => 0);
  if (modelCount > 0) {
    let q = Model.find(filter);
    if (Object.keys(sort).length) q = q.sort(sort);
    return q.lean();
  }
  const rawCol = getRawCollection(rawCollectionName);
  if (!rawCol) return [];
  let cursor = rawCol.find(filter);
  if (Object.keys(sort).length) cursor = cursor.sort(sort);
  return cursor.toArray();
};

export const listDestinations = async ({ region = 'all', search = '' } = {}) => {
  const andConditions = [ACTIVE_MATCH];
  if (region === 'india' || region === 'international') {
    andConditions.push({ region });
  }
  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    andConditions.push({ $or: [{ name: rx }, { country: rx }] });
  }

  const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const destinations = await findFromModelOrRaw(Destination, 'destinations', filter, {
    displayOrder: 1,
    display_order: 1,
    legacyId: 1,
    id: 1,
  });

  const pkgCount = await Package.estimatedDocumentCount().catch(() => 0);
  let countBySlug = new Map();
  let countByDestId = new Map();

  if (pkgCount > 0) {
    const counts = await Package.aggregate([
      { $match: ACTIVE_MATCH },
      { $group: { _id: '$destinationSlug', count: { $sum: 1 } } },
    ]);
    countBySlug = new Map(counts.map((c) => [String(c._id || '').toLowerCase(), c.count]));
  } else {
    const rawPkgs = getRawCollection('tour_packages');
    if (rawPkgs) {
      const counts = await rawPkgs
        .aggregate([
          { $match: ACTIVE_MATCH },
          { $group: { _id: '$destination_id', count: { $sum: 1 } } },
        ])
        .toArray();
      countByDestId = new Map(counts.map((c) => [Number(c._id), c.count]));
    }
  }

  return destinations.map((d) => {
    const numId = Number(d.id ?? d.legacyId);
    const tripCount =
      countBySlug.get(String(d.slug || '').toLowerCase()) ?? countByDestId.get(numId) ?? 0;
    return {
      id: d.legacyId ?? d.id ?? String(d._id),
      name: d.name,
      slug: d.slug,
      country: d.country,
      region: d.region,
      state_or_province: d.stateOrProvince || d.state_or_province || null,
      short_tagline: d.shortTagline || d.short_tagline || null,
      description: d.description || null,
      image_url: d.imageUrl || d.image_url || null,
      is_featured: Boolean(d.isFeatured ?? d.is_featured),
      display_order: d.displayOrder ?? d.display_order ?? 0,
      trip_count: tripCount,
    };
  });
};

export const listTourPackages = async ({
  destination = '',
  duration = '',
  search = '',
  userId = null,
} = {}) => {
  const andConditions = [ACTIVE_MATCH];

  if (destination && destination.trim()) {
    const clean = destination.trim();
    const rx = new RegExp(escapeRegex(clean), 'i');
    andConditions.push({
      $or: [
        { destinationName: rx },
        { destination_name: rx },
        { destinationSlug: clean.toLowerCase() },
        { destination_slug: clean.toLowerCase() },
        { title: rx },
      ],
    });
  }

  if (duration && Number(duration) > 0) {
    const d = Number(duration);
    andConditions.push({ $or: [{ 'duration.days': d }, { duration_days: d }] });
  }

  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    andConditions.push({ $or: [{ title: rx }, { destinationName: rx }, { destination_name: rx }] });
  }

  const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const rows = await findFromModelOrRaw(Package, 'tour_packages', filter, {
    isTrending: -1,
    is_trending: -1,
    trendingOrder: 1,
    trending_order: 1,
    legacyId: 1,
    id: 1,
  });

  let wishlistedSet = new Set();
  if (userId && rows.length) {
    const wl = await Wishlist.find({
      userId,
      packageKey: { $in: rows.map((p) => String(p.packageId || p.id || p._id)) },
    })
      .select('packageKey')
      .lean()
      .catch(() => []);
    wishlistedSet = new Set(wl.map((w) => w.packageKey));
  }

  return rows.map((pkg) => {
    const idVal = pkg.legacyId ?? pkg.id ?? pkg.packageId ?? String(pkg._id);
    return {
      id: idVal,
      packageId: pkg.packageId || pkg.slug || String(idVal),
      title: pkg.title,
      slug: pkg.slug,
      subtitle: pkg.subtitle || null,
      description: pkg.description || null,
      region: pkg.region || 'india',
      trip_style: pkg.tripStyle || pkg.trip_style || 'Adventure',
      duration_days: Number(pkg.duration?.days ?? pkg.duration_days ?? 1),
      duration_nights: Number(pkg.duration?.nights ?? pkg.duration_nights ?? 0),
      duration_label: pkg.duration?.label || pkg.duration_label || '',
      base_price: Number(pkg.pricing?.adultPrice ?? pkg.base_price ?? 0),
      currency: pkg.pricing?.currency || pkg.currency || 'INR',
      hero_image_url: pkg.heroImageUrl || pkg.hero_image_url || null,
      is_trending: Boolean(pkg.isTrending ?? pkg.is_trending),
      trending_order: pkg.trendingOrder ?? pkg.trending_order ?? 0,
      destination_name: pkg.destinationName || pkg.destination_name || '',
      destination_slug: pkg.destinationSlug || pkg.destination_slug || '',
      country: pkg.country || 'India',
      inclusions: (pkg.inclusions || []).filter((i) => i.isIncluded !== false && i.is_included !== 0),
      isWishlisted: wishlistedSet.has(String(pkg.packageId || idVal)),
    };
  });
};

export const listHotels = async ({ region = 'all', minRating = 0 } = {}) => {
  const andConditions = [ACTIVE_MATCH];
  if (region === 'india' || region === 'international') {
    andConditions.push({ region });
  }
  if (minRating && Number(minRating) > 0) {
    const r = Number(minRating);
    andConditions.push({ $or: [{ starRating: { $gte: r } }, { star_rating: { $gte: r } }] });
  }

  const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const rows = await findFromModelOrRaw(Hotel, 'hotels', filter, {
    starRating: -1,
    star_rating: -1,
    legacyId: 1,
    id: 1,
  });

  return rows.map((h) => ({
    id: h.legacyId ?? h.id ?? String(h._id),
    name: h.name,
    slug: h.slug,
    star_rating: h.starRating ?? h.star_rating,
    address: h.address,
    image_url: h.imageUrl || h.image_url,
    is_verified: Boolean(h.isVerified ?? h.is_verified),
    destination_name: h.destinationName || h.destination_name || '',
    country: h.country || '',
    region: h.region || 'india',
  }));
};

export const listLocalGuides = async ({
  region = 'all',
  language = '',
  specialty = '',
  minRating = 0,
} = {}) => {
  const andConditions = [ACTIVE_MATCH];
  if (region === 'india' || region === 'international') {
    andConditions.push({ region });
  }
  if (language && language.trim()) {
    andConditions.push({ languages: new RegExp(escapeRegex(language.trim()), 'i') });
  }
  if (specialty && specialty.trim()) {
    const rx = new RegExp(escapeRegex(specialty.trim()), 'i');
    andConditions.push({ $or: [{ specialty: rx }, { specialties: rx }] });
  }
  if (minRating && Number(minRating) > 0) {
    andConditions.push({ rating: { $gte: Number(minRating) } });
  }

  const filter = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const rows = await findFromModelOrRaw(LocalGuide, 'local_guides', filter, {
    rating: -1,
    legacyId: 1,
    id: 1,
  });

  return rows.map((lg) => ({
    id: lg.legacyId ?? lg.id ?? String(lg._id),
    full_name: lg.fullName || lg.full_name,
    languages: lg.languages,
    specialties: lg.specialty || lg.specialties,
    daily_rate: lg.pricePerDay ?? lg.daily_rate,
    rating: lg.rating,
    avatar_url: lg.avatarUrl || lg.avatar_url,
    is_verified: Boolean(lg.isVerified ?? lg.is_verified),
    city: lg.destinationName || lg.city || '',
    country: lg.country || '',
    region: lg.region || 'india',
  }));
};

export const listOffers = async ({ sort = 'discount' } = {}) => {
  const sortOrder =
    sort === 'expiry'
      ? { validTo: 1, valid_until: 1 }
      : { discountValue: -1, discount_value: -1 };
  const rows = await findFromModelOrRaw(Offer, 'offers', ACTIVE_MATCH, sortOrder);
  return rows.map((o) => ({
    id: o.legacyId ?? o.id ?? String(o._id),
    title: o.title,
    promo_code: o.code || o.promo_code,
    discount_type: o.discountType || o.discount_type,
    discount_value: o.discountValue ?? o.discount_value,
    max_discount: o.maxDiscount ?? o.max_discount,
    subtitle: o.description || o.subtitle,
    valid_from: o.validFrom || o.valid_from,
    valid_until: o.validTo || o.valid_until,
    is_active: Boolean(o.isActive ?? o.is_active),
  }));
};

export default {
  listDestinations,
  listTourPackages,
  listHotels,
  listLocalGuides,
  listOffers,
};
