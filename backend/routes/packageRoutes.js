import express from 'express';
import { authenticate, optionalAuth } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import {
  getCheckoutConfig,
  downloadPackageItineraryPdf,
  getPackageDetails,
  quotePackageCustomization,
  getPackageCustomization,
  savePackageCustomization,
  createPackageBookingDraft,
  fetchBookingDraft,
} from '../controllers/packageController.js';

const router = express.Router();

router.get('/checkout-config', optionalAuth, getCheckoutConfig);
router.get('/:packageId', optionalAuth, getPackageDetails);
router.post('/:packageId/itinerary-pdf', optionalAuth, downloadPackageItineraryPdf);
router.post('/:packageId/quote', optionalAuth, quotePackageCustomization);
router.get(
  '/:packageId/customization',
  authenticate,
  authorizeRoles('user', 'super_admin'),
  getPackageCustomization
);
router.put(
  '/:packageId/customization',
  authenticate,
  authorizeRoles('user', 'super_admin'),
  savePackageCustomization
);
router.post(
  '/booking-drafts/create',
  authenticate,
  authorizeRoles('user', 'super_admin'),
  createPackageBookingDraft
);
router.get(
  '/booking-drafts/:draftId',
  authenticate,
  authorizeRoles('user', 'super_admin'),
  fetchBookingDraft
);

export default router;
