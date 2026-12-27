import * as homeService from '../services/homeService.js';
import { SearchHistory } from '../config/database.js';

export const getHome = async (req, res, next) => {
  try {
    const data = await homeService.getHomeData(req.user?.id || null);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getTrending = async (req, res, next) => {
  try {
    const { region = 'all' } = req.query;
    const packages = await homeService.getTrendingPackages({
      region,
      userId: req.user?.id || null,
    });
    res.json({ success: true, data: packages });
  } catch (error) {
    next(error);
  }
};

export const getDestinationSuggestions = async (req, res, next) => {
  try {
    const { q = '' } = req.query;
    const suggestions = await homeService.getDestinationSuggestions(q);
    res.json({ success: true, data: suggestions });
  } catch (error) {
    next(error);
  }
};

export const searchTrips = async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    const {
      destination,
      country,
      countryCode,
      locationType,
      locationId,
      travelDate,
      tripStyle,
      category,
      region,
      days,
      cursor,
      limit,
      userId: req.user?.id || null,
    } = req.query;
    const outcome = await homeService.searchOrGenerateDestinationPackages({
      destination,
      country,
      countryCode,
      locationType,
      locationId,
      travelDate,
      tripStyle,
      category,
      region,
      days,
      cursor,
      limit,
      userId: req.user?.id || null,
    });
    if (outcome.source === 'db_unavailable') {
      return res.status(503).json({
        success: false,
        message: 'Database temporarily unavailable. Please try again shortly.',
      });
    }
    res.json({
      success: true,
      data: outcome.packages,
      total: outcome.total ?? outcome.packages.length,
      nextCursor: outcome.nextCursor ?? null,
      hasMore: Boolean(outcome.hasMore),
      source: outcome.source,
      generationStatus: outcome.generationStatus,
      generationRequired: outcome.generationRequired,
      location: {
        destination: outcome.resolvedDestination || String(destination || '').trim(),
        country: outcome.resolvedCountry || String(country || '').trim(),
        countryCode: String(outcome.resolvedCountryCode || countryCode || '').trim().toUpperCase(),
        locationType: String(outcome.resolvedLocationType || locationType || '').trim(),
        locationId: String(outcome.resolvedLocationId || locationId || '').trim(),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSearchHistory = async (req, res, next) => {
  try {
    const userId = req.user?.id ?? req.user?._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    const result = await SearchHistory.deleteMany({ userId: String(userId) });
    return res.json({ success: true, deletedCount: Number(result?.deletedCount || 0) });
  } catch (error) {
    return next(error);
  }
};

export default {
  getHome,
  getTrending,
  getDestinationSuggestions,
  searchTrips,
  deleteSearchHistory,
};
