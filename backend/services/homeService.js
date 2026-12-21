import pool from '../config/database.js';

const attachPackageInclusionsAndWishlist = async (packages, userId = null) => {
  if (!packages.length) return [];

  const packageIds = packages.map((pkg) => pkg.id);
  const placeholders = packageIds.map(() => '?').join(',');

  const [inclusions] = await pool.query(
    `SELECT package_id, inclusion_type, label, details, is_included
     FROM package_inclusions
     WHERE package_id IN (${placeholders}) AND is_included = 1`,
    packageIds
  );

  let wishlistedSet = new Set();
  if (userId) {
    const [wishlistRows] = await pool.query(
      `SELECT package_id FROM wishlists WHERE user_id = ? AND package_id IN (${placeholders})`,
      [userId, ...packageIds]
    );
    wishlistedSet = new Set(wishlistRows.map((row) => row.package_id));
  }

  const inclusionsByPkg = inclusions.reduce((acc, item) => {
    if (!acc[item.package_id]) acc[item.package_id] = [];
    acc[item.package_id].push(item);
    return acc;
  }, {});

  return packages.map((pkg) => ({
    ...pkg,
    inclusions: inclusionsByPkg[pkg.id] || [],
    isWishlisted: wishlistedSet.has(pkg.id),
  }));
};

export const getHomeData = async (userId = null) => {
  const [categories] = await pool.query(
    `SELECT id, name, slug, icon_key, bg_color, description
     FROM travel_categories
     WHERE is_active = 1
     ORDER BY display_order ASC
     LIMIT 6`
  );

  const [trendingRaw] = await pool.query(
    `SELECT tp.id, tp.title, tp.slug, tp.subtitle, tp.region, tp.trip_style,
            tp.duration_days, tp.duration_nights, tp.duration_label,
            tp.base_price, tp.currency, tp.hero_image_url,
            d.name AS destination_name, d.slug AS destination_slug, d.country
     FROM tour_packages tp
     LEFT JOIN destinations d ON tp.destination_id = d.id
     WHERE tp.is_active = 1 AND tp.is_trending = 1
     ORDER BY tp.trending_order ASC, tp.id ASC
     LIMIT 3`
  );

  const trendingPackages = await attachPackageInclusionsAndWishlist(trendingRaw, userId);

  const [featuredDestinations] = await pool.query(
    `SELECT id, name, slug, country, region, short_tagline, image_url, display_order
     FROM destinations
     WHERE is_active = 1 AND is_featured = 1
     ORDER BY display_order ASC
     LIMIT 5`
  );

  const [offerRows] = await pool.query(
    `SELECT id, title, slug, promo_code, discount_type, discount_value, max_discount,
            min_booking_amount, subtitle, valid_from, valid_until
     FROM offers
     WHERE is_active = 1
       AND is_featured_home = 1
       AND NOW() BETWEEN valid_from AND valid_until
     ORDER BY id DESC
     LIMIT 1`
  );

  return {
    hero: {
      headlineLine1: 'Your Journey,',
      headlineLine2: 'Your Way.',
      subtitle: 'Discover India and beyond.',
      locationLabel: 'Alleppey, Kerala',
      imageUrl: '/images/hero-kerala.jpg',
    },
    categories,
    trendingPackages,
    featuredDestinations,
    activeOffer: offerRows[0] || null,
  };
};

export const getTrendingPackages = async ({ region = 'all', userId = null }) => {
  const normalizedRegion = String(region || 'all').toLowerCase();
  const params = [];
  let regionClause = '';

  if (normalizedRegion === 'india' || normalizedRegion === 'international') {
    regionClause = 'AND tp.region = ?';
    params.push(normalizedRegion);
  }

  const [rows] = await pool.query(
    `SELECT tp.id, tp.title, tp.slug, tp.subtitle, tp.region, tp.trip_style,
            tp.duration_days, tp.duration_nights, tp.duration_label,
            tp.base_price, tp.currency, tp.hero_image_url,
            d.name AS destination_name, d.slug AS destination_slug, d.country
     FROM tour_packages tp
     LEFT JOIN destinations d ON tp.destination_id = d.id
     WHERE tp.is_active = 1 ${regionClause}
     ORDER BY tp.is_trending DESC, tp.trending_order ASC, tp.id ASC
     LIMIT 3`,
    params
  );

  return attachPackageInclusionsAndWishlist(rows, userId);
};

export const getDestinationSuggestions = async (query = '') => {
  const trimmed = String(query || '').trim();
  if (!trimmed) {
    const [rows] = await pool.query(
      `SELECT id, name, slug, country, region, state_or_province, short_tagline
       FROM destinations
       WHERE is_active = 1
       ORDER BY is_featured DESC, display_order ASC, name ASC
       LIMIT 10`
    );
    return rows;
  }

  const likePattern = `%${trimmed}%`;
  const [rows] = await pool.query(
    `SELECT id, name, slug, country, region, state_or_province, short_tagline
     FROM destinations
     WHERE is_active = 1
       AND (name LIKE ? OR country LIKE ? OR state_or_province LIKE ?)
     ORDER BY
       CASE WHEN name LIKE ? THEN 0 ELSE 1 END,
       is_featured DESC,
       name ASC
     LIMIT 10`,
    [likePattern, likePattern, likePattern, `${trimmed}%`]
  );
  return rows;
};

export const searchPackages = async ({
  destination = '',
  tripStyle = '',
  category = '',
  region = '',
  days = null,
  userId = null,
}) => {
  const conditions = ['tp.is_active = 1'];
  const params = [];

  if (destination && destination.trim()) {
    const pattern = `%${destination.trim()}%`;
    conditions.push('(d.name LIKE ? OR d.country LIKE ? OR d.slug LIKE ? OR tp.title LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  if (tripStyle && tripStyle !== 'Any style') {
    conditions.push('LOWER(tp.trip_style) = LOWER(?)');
    params.push(tripStyle.trim());
  }

  if (category && category.trim()) {
    conditions.push('(LOWER(tc.slug) = LOWER(?) OR LOWER(tc.name) = LOWER(?))');
    params.push(category.trim(), category.trim());
  }

  if (region && (region === 'india' || region === 'international')) {
    conditions.push('tp.region = ?');
    params.push(region);
  }

  if (days && Number(days) > 0) {
    conditions.push('tp.duration_days <= ?');
    params.push(Number(days) + 2);
  }

  const [rows] = await pool.query(
    `SELECT tp.id, tp.title, tp.slug, tp.subtitle, tp.description, tp.region, tp.trip_style,
            tp.duration_days, tp.duration_nights, tp.duration_label,
            tp.base_price, tp.currency, tp.hero_image_url,
            d.name AS destination_name, d.slug AS destination_slug, d.country,
            tc.name AS category_name, tc.slug AS category_slug,
            ta.agency_name
     FROM tour_packages tp
     LEFT JOIN destinations d ON tp.destination_id = d.id
     LEFT JOIN travel_categories tc ON tp.category_id = tc.id
     LEFT JOIN travel_agencies ta ON tp.agency_id = ta.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY tp.is_trending DESC, tp.trending_order ASC, tp.base_price ASC`,
    params
  );

  return attachPackageInclusionsAndWishlist(rows, userId);
};

export default {
  getHomeData,
  getTrendingPackages,
  getDestinationSuggestions,
  searchPackages,
};
