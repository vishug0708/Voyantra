import pool from '../config/database.js';

export const listDestinations = async ({ region = 'all', search = '' } = {}) => {
  const conditions = ['d.is_active = 1'];
  const params = [];

  if (region === 'india' || region === 'international') {
    conditions.push('d.region = ?');
    params.push(region);
  }

  if (search && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push('(LOWER(d.name) LIKE LOWER(?) OR LOWER(d.country) LIKE LOWER(?))');
    params.push(pattern, pattern);
  }

  const [rows] = await pool.query(
    `SELECT d.id, d.name, d.slug, d.country, d.region, d.state_or_province,
            d.short_tagline, d.description, d.image_url, d.is_featured, d.display_order,
            COUNT(tp.id) AS trip_count
     FROM destinations d
     LEFT JOIN tour_packages tp ON tp.destination_id = d.id AND tp.is_active = 1
     WHERE ${conditions.join(' AND ')}
     GROUP BY d.id
     ORDER BY d.display_order ASC, d.id ASC`,
    params
  );

  return rows;
};

export const listTourPackages = async ({
  destination = '',
  duration = '',
  search = '',
  userId = null,
} = {}) => {
  const conditions = ['tp.is_active = 1'];
  const params = [];

  if (destination && destination.trim()) {
    const pattern = `%${destination.trim()}%`;
    conditions.push('(LOWER(d.name) LIKE LOWER(?) OR LOWER(d.slug) = LOWER(?))');
    params.push(pattern, destination.trim());
  }

  if (duration && Number(duration) > 0) {
    conditions.push('tp.duration_days = ?');
    params.push(Number(duration));
  }

  if (search && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push('(LOWER(tp.title) LIKE LOWER(?) OR LOWER(d.name) LIKE LOWER(?))');
    params.push(pattern, pattern);
  }

  const [rows] = await pool.query(
    `SELECT tp.id, tp.title, tp.slug, tp.subtitle, tp.description, tp.region, tp.trip_style,
            tp.duration_days, tp.duration_nights, tp.duration_label,
            tp.base_price, tp.currency, tp.hero_image_url, tp.is_trending, tp.trending_order,
            d.name AS destination_name, d.slug AS destination_slug, d.country
     FROM tour_packages tp
     LEFT JOIN destinations d ON tp.destination_id = d.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY tp.is_trending DESC, tp.trending_order ASC, tp.id ASC`,
    params
  );

  if (!rows.length) return [];

  const pkgIds = rows.map((r) => r.id);
  const placeholders = pkgIds.map(() => '?').join(',');
  const [inclusions] = await pool.query(
    `SELECT package_id, inclusion_type, label, details
     FROM package_inclusions
     WHERE package_id IN (${placeholders}) AND is_included = 1`,
    pkgIds
  );

  let wishlistedSet = new Set();
  if (userId) {
    const [wl] = await pool.query(
      `SELECT package_id FROM wishlists WHERE user_id = ? AND package_id IN (${placeholders})`,
      [userId, ...pkgIds]
    );
    wishlistedSet = new Set(wl.map((w) => w.package_id));
  }

  const incByPkg = inclusions.reduce((acc, inc) => {
    if (!acc[inc.package_id]) acc[inc.package_id] = [];
    acc[inc.package_id].push(inc);
    return acc;
  }, {});

  return rows.map((pkg) => ({
    ...pkg,
    inclusions: incByPkg[pkg.id] || [],
    isWishlisted: wishlistedSet.has(pkg.id),
  }));
};

export const listHotels = async ({ region = 'all', minRating = 0 } = {}) => {
  const conditions = ['h.is_active = 1'];
  const params = [];

  if (region === 'india' || region === 'international') {
    conditions.push('d.region = ?');
    params.push(region);
  }

  if (minRating && Number(minRating) > 0) {
    conditions.push('h.star_rating >= ?');
    params.push(Number(minRating));
  }

  const [rows] = await pool.query(
    `SELECT h.id, h.name, h.slug, h.star_rating, h.address, h.image_url, h.is_verified,
            d.name AS destination_name, d.country, d.region
     FROM hotels h
     LEFT JOIN destinations d ON h.destination_id = d.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY h.star_rating DESC, h.id ASC`,
    params
  );

  return rows;
};

export const listLocalGuides = async ({ region = 'all', language = '', specialty = '', minRating = 0 } = {}) => {
  const conditions = ['lg.is_active = 1'];
  const params = [];

  if (region === 'india' || region === 'international') {
    conditions.push('d.region = ?');
    params.push(region);
  }

  if (language && language.trim()) {
    conditions.push('LOWER(lg.languages) LIKE LOWER(?)');
    params.push(`%${language.trim()}%`);
  }

  if (specialty && specialty.trim()) {
    conditions.push('LOWER(lg.specialties) LIKE LOWER(?)');
    params.push(`%${specialty.trim()}%`);
  }

  if (minRating && Number(minRating) > 0) {
    conditions.push('lg.rating >= ?');
    params.push(Number(minRating));
  }

  const [rows] = await pool.query(
    `SELECT lg.id, lg.full_name, lg.languages, lg.specialties, lg.experience_years,
            lg.daily_rate, lg.rating, lg.avatar_url, lg.is_verified,
            d.name AS city, d.country, d.region
     FROM local_guides lg
     LEFT JOIN destinations d ON lg.destination_id = d.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY lg.rating DESC, lg.id ASC`,
    params
  );

  return rows;
};

export const listOffers = async ({ sort = 'discount' } = {}) => {
  const orderClause =
    sort === 'expiry'
      ? 'ORDER BY valid_until ASC, id ASC'
      : 'ORDER BY discount_value DESC, id ASC';

  const [rows] = await pool.query(
    `SELECT id, title, slug, promo_code, discount_type, discount_value, max_discount,
            min_booking_amount, subtitle, valid_from, valid_until, is_featured_home, is_active
     FROM offers
     WHERE is_active = 1
     ${orderClause}`
  );

  return rows;
};

export default {
  listDestinations,
  listTourPackages,
  listHotels,
  listLocalGuides,
  listOffers,
};
