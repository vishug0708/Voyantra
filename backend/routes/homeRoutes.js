import express from 'express';
import { query } from 'express-validator';
import {
  getHome,
  getTrending,
  getDestinationSuggestions,
  searchTrips,
} from '../controllers/homeController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/home', optionalAuth, getHome);

router.get(
  '/home/trending',
  optionalAuth,
  [query('region').optional().isIn(['all', 'india', 'international'])],
  getTrending
);

router.get('/destinations/suggestions', getDestinationSuggestions);
router.get('/trips/search', optionalAuth, searchTrips);

export default router;
