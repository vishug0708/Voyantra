import express from 'express';
import multer from 'multer';
import {
  listBookings,
  getBookingById,
  downloadVoucher,
  getRefundDetails,
  cancelBooking,
  reviewBooking,
  saveDraftTravellers,
  uploadDraftDocument,
  removeDraftDocument,
  applyDraftCoupon,
  acceptDraftTerms,
  createDraftPaymentOrder,
  verifyDraftPayment,
  razorpayWebhook,
  getDraftPaymentStatus,
  adminListBookings,
  adminAssignGuide,
  adminCancelBooking,
} from '../controllers/bookingController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = express.Router();

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Razorpay server-to-server webhook must remain public (verified via HMAC signature)
router.post('/webhook/razorpay', razorpayWebhook);

router.use(authenticate, authorizeRoles('user', 'super_admin'));

// Admin booking & local guide management endpoints
router.get('/admin/summary', authorizeRoles('super_admin'), adminListBookings);
router.post('/admin/:bookingId/assign-guide', authorizeRoles('super_admin'), adminAssignGuide);
router.post('/admin/:bookingId/cancel', authorizeRoles('super_admin'), adminCancelBooking);

// Phase 3 checkout draft endpoints
router.put('/drafts/:draftId/travellers', saveDraftTravellers);
router.post(
  '/drafts/:draftId/documents',
  documentUpload.single('file'),
  uploadDraftDocument
);
router.delete('/drafts/:draftId/documents/:travellerIndex/:side', removeDraftDocument);
router.post('/drafts/:draftId/coupon', applyDraftCoupon);
router.post('/drafts/:draftId/terms', acceptDraftTerms);
router.post('/drafts/:draftId/payment/order', createDraftPaymentOrder);
router.post('/drafts/:draftId/payment/verify', verifyDraftPayment);
router.get('/drafts/:draftId/payment/status', getDraftPaymentStatus);

// Traveller & admin booking management endpoints
router.get('/', listBookings);
router.get('/:bookingId', getBookingById);
router.get('/:bookingId/voucher', downloadVoucher);
router.get('/:bookingId/refund', getRefundDetails);
router.post('/:bookingId/cancel', cancelBooking);
router.post('/:bookingId/review', reviewBooking);

export default router;
