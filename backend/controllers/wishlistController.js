import pool from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';

export const getWishlist = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT tp.id, tp.title, tp.slug, tp.subtitle, tp.region, tp.trip_style,
              tp.duration_days, tp.duration_nights, tp.duration_label,
              tp.base_price, tp.currency, tp.hero_image_url,
              d.name AS destination_name, d.slug AS destination_slug
       FROM wishlists w
       INNER JOIN tour_packages tp ON w.package_id = tp.id
       LEFT JOIN destinations d ON tp.destination_id = d.id
       WHERE w.user_id = ? AND tp.is_active = 1
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
};

export const toggleWishlist = async (req, res, next) => {
  try {
    const packageId = Number(req.params.packageId);
    if (!Number.isInteger(packageId) || packageId <= 0) {
      return next(new AppError('Invalid package ID.', 400));
    }

    const [existing] = await pool.query(
      'SELECT id FROM wishlists WHERE user_id = ? AND package_id = ? LIMIT 1',
      [req.user.id, packageId]
    );

    if (existing.length) {
      await pool.query('DELETE FROM wishlists WHERE id = ?', [existing[0].id]);
      return res.json({ success: true, data: { packageId, isWishlisted: false } });
    }

    await pool.query('INSERT INTO wishlists (user_id, package_id) VALUES (?, ?)', [
      req.user.id,
      packageId,
    ]);
    return res.status(201).json({ success: true, data: { packageId, isWishlisted: true } });
  } catch (error) {
    next(error);
  }
};

export default { getWishlist, toggleWishlist };
