import {
  Destination,
  Package,
  Offer,
  TravelCategory,
  Wishlist,
} from '../config/database.js';

const formatPackageCard = (pkg, wishlistedKeys = new Set()) => ({
  id: pkg.legacyId || pkg.packageId || String(pkg._id),
  packageId: pkg.packageId,
  title: pkg.title,
  slug: pkg.slug,
  subtitle: pkg.subtitle,
  region: pkg.region,
  trip_style: pkg.tripStyle,
  duration_days: pkg.duration?.days,
  duration_nights: pkg.duration?.nights,
  duration_label: pkg.duration?.label,
  base_price: pkg.pricing?.adultPrice,
  currency: pkg.pricing?.currency || 'INR',
  hero_image_url: pkg.heroImageUrl,
  destination_name: pkg.destinationName,
  destination_slug: pkg.destinationSlug,
  country: pkg.country,
  inclusions: (pkg.inclusions || []).filter((i) => i.isIncluded !== false),
  isWishlisted: wishlistedKeys.has(pkg.packageId) || wishlistedKeys.has(String(pkg._id)),
});

export const getHomeData = async (userId = null) => {
  const [categoriesRaw, trendingRaw, featuredDestinationsRaw, activeOfferRaw] = await Promise.all([
    TravelCategory.find({ isActive: true }).sort({ displayOrder: 1 }).limit(6).lean(),
    Package.find({ isActive: true, isTrending: true })
      .sort({ trendingOrder: 1, legacyId: 1 })
      .limit(3)
      .lean(),
    Destination.find({ isActive: true, isFeatured: true })
      .sort({ displayOrder: 1 })
      .limit(5)
      .lean(),
    Offer.findOne({
      isActive: true,
      validFrom: { $lte: new Date() },
      validTo: { $gte: new Date() },
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  let wishlistedKeys = new Set();
  if (userId && trendingRaw.length) {
    const wl = await Wishlist.find({
      userId,
      packageKey: { $in: trendingRaw.map((p) => p.packageId) },
    })
      .select('packageKey')
      .lean();
    wishlistedKeys = new Set(wl.map((w) => w.packageKey));
  }

  return {
    hero: {
      headlineLine1: 'Your Journey,',
      headlineLine2: 'Your Way.',
      subtitle: 'Discover India and beyond.',
      locationLabel: 'Alleppey, Kerala',
      imageUrl: '/images/hero-kerala.jpg',
    },
    categories: categoriesRaw.map((c) => ({
      id: c.legacyId || String(c._id),
      name: c.name,
      slug: c.slug,
      icon_key: c.iconKey,
      description: c.description,
    })),
    trendingPackages: trendingRaw.map((p) => formatPackageCard(p, wishlistedKeys)),
    featuredDestinations: featuredDestinationsRaw.map((d) => ({
      id: d.legacyId || String(d._id),
      name: d.name,
      slug: d.slug,
      country: d.country,
      region: d.region,
      short_tagline: d.shortTagline,
      image_url: d.imageUrl,
      display_order: d.displayOrder,
    })),
    activeOffer: activeOfferRaw
      ? {
          id: activeOfferRaw.legacyId || String(activeOfferRaw._id),
          title: activeOfferRaw.title,
          promo_code: activeOfferRaw.code,
          discount_type: activeOfferRaw.discountType,
          discount_value: activeOfferRaw.discountValue,
          max_discount: activeOfferRaw.maxDiscount,
          valid_from: activeOfferRaw.validFrom,
          valid_until: activeOfferRaw.validTo,
        }
      : null,
  };
};

export const getTrendingPackages = async ({ region = 'all', userId = null } = {}) => {
  const normalizedRegion = String(region || 'all').toLowerCase();
  const query = { isActive: true };
  if (normalizedRegion === 'india' || normalizedRegion === 'international') {
    query.region = normalizedRegion;
  }

  const rows = await Package.find(query)
    .sort({ isTrending: -1, trendingOrder: 1, legacyId: 1 })
    .limit(3)
    .lean();

  let wishlistedKeys = new Set();
  if (userId && rows.length) {
    const wl = await Wishlist.find({
      userId,
      packageKey: { $in: rows.map((p) => p.packageId) },
    })
      .select('packageKey')
      .lean();
    wishlistedKeys = new Set(wl.map((w) => w.packageKey));
  }

  return rows.map((p) => formatPackageCard(p, wishlistedKeys));
};
