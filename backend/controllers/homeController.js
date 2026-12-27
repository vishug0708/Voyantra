import * as homeService from '../services/homeService.js';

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
      userId: req.user?.id || null,
    });
    res.json({
      success: true,
      data: outcome.packages,
      source: outcome.source,
      generationStatus: outcome.generationStatus,
      generationRequired: outcome.generationRequired,
      location: {
        destination: String(destination || '').trim(),
        country: String(country || '').trim(),
        countryCode: String(countryCode || '').trim().toUpperCase(),
        locationType: String(locationType || '').trim(),
        locationId: String(locationId || '').trim(),
      },
    });
  } catch (error) {
    next(error);
  }
};

export default {
  getHome,
  getTrending,
  getDestinationSuggestions,
  searchTrips,
};
