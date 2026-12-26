import mongoose from 'mongoose';
import { Wishlist, Package } from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';

export const getWishlist = async (req, res, next) => {
  try {
    const items = await Wishlist.find({ userId: req.user._id || req.user.id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'packageId',
        match: { isActive: true },
      })
      .lean();

    const rows = items
      .filter((w) => w.packageId)
      .map((w) => {
        const p = w.packageId;
        return {
          id: p.legacyId || p.packageId || String(p._id),
          packageId: p.packageId,
          title: p.title,
          slug: p.slug,
          subtitle: p.subtitle,
          region: p.region,
          trip_style: p.tripStyle,
          duration_days: p.duration?.days,
          duration_nights: p.duration?.nights,
          duration_label: p.duration?.label,
          base_price: p.pricing?.adultPrice,
          currency: p.pricing?.currency || 'INR',
          hero_image_url: p.heroImageUrl,
          destination_name: p.destinationName,
          destination_slug: p.destinationSlug,
        };
      });

    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
};

export const toggleWishlist = async (req, res, next) => {
  try {
    const rawParam = String(req.params.packageId || '').trim();
    if (!rawParam) {
      return next(new AppError('Invalid package ID.', 400));
    }

    const userId = req.user._id || req.user.id;
    const pkgQuery = mongoose.Types.ObjectId.isValid(rawParam)
      ? { _id: rawParam }
      : /^\d+$/.test(rawParam)
        ? { $or: [{ legacyId: Number(rawParam) }, { packageId: rawParam }] }
        : { $or: [{ packageId: rawParam }, { slug: rawParam }] };

    const pkg = await Package.findOne(pkgQuery).select('_id legacyId packageId').lean();
    const packageKey = pkg ? pkg.packageId : rawParam;

    const existing = await Wishlist.findOne({ userId, packageKey }).lean();
    if (existing) {
      await Wishlist.deleteOne({ _id: existing._id });
      return res.json({
        success: true,
        data: { packageId: pkg?.legacyId || packageKey, isWishlisted: false },
      });
    }

    await Wishlist.create({
      userId,
      packageId: pkg?._id || null,
      legacyPackageId: pkg?.legacyId || null,
      packageKey,
    });

    return res.status(201).json({
      success: true,
      data: { packageId: pkg?.legacyId || packageKey, isWishlisted: true },
    });
  } catch (error) {
    next(error);
  }
};

export default { getWishlist, toggleWishlist };
