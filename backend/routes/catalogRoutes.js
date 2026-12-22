import express from 'express';
import { optionalAuth } from '../middleware/authMiddleware.js';
import {
  getDestinations,
  getTourPackages,
  getHotels,
  getLocalGuides,
  getOffers,
} from '../controllers/catalogController.js';

const router = express.Router();

router.get('/destinations', getDestinations);
router.get('/tour-packages', optionalAuth, getTourPackages);
router.get('/hotels', getHotels);
router.get('/local-guides', getLocalGuides);
router.get('/offers', getOffers);

export default router;
