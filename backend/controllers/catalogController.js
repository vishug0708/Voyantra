import * as catalogService from '../services/catalogService.js';

export const getDestinations = async (req, res, next) => {
  try {
    const { region = 'all', search = '' } = req.query;
    const data = await catalogService.listDestinations({ region, search });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getTourPackages = async (req, res, next) => {
  try {
    const { destination = '', duration = '', search = '' } = req.query;
    const data = await catalogService.listTourPackages({
      destination,
      duration,
      search,
      userId: req.user?.id || null,
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getHotels = async (req, res, next) => {
  try {
    const { region = 'all', minRating = 0 } = req.query;
    const data = await catalogService.listHotels({ region, minRating });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getLocalGuides = async (req, res, next) => {
  try {
    const { region = 'all', language = '', specialty = '', minRating = 0 } = req.query;
    const data = await catalogService.listLocalGuides({
      region,
      language,
      specialty,
      minRating,
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getOffers = async (req, res, next) => {
  try {
    const { sort = 'discount' } = req.query;
    const data = await catalogService.listOffers({ sort });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export default {
  getDestinations,
  getTourPackages,
  getHotels,
  getLocalGuides,
  getOffers,
};
