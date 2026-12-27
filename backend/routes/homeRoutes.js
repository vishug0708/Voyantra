import express from 'express';
import { query } from 'express-validator';
import { rateLimit } from 'express-rate-limit';
import {
  getHome,
  getTrending,
  getDestinationSuggestions,
  searchTrips,
} from '../controllers/homeController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

const suggestionsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many location searches. Please wait a moment.' },
});

router.get('/home', optionalAuth, getHome);

router.get(
  '/home/trending',
  optionalAuth,
  [query('region').optional().isIn(['all', 'india', 'international'])],
  getTrending
);

router.get('/destinations/suggestions', suggestionsLimiter, getDestinationSuggestions);
router.get('/trips/search', optionalAuth, searchTrips);

export default router;
