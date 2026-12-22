import express from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import {
  listBookings,
  getBookingById,
  downloadVoucher,
  getRefundDetails,
  cancelBooking,
  reviewBooking,
} from '../controllers/bookingController.js';

const router = express.Router();

router.use(authenticate, authorizeRoles('user', 'super_admin'));

router.get('/', listBookings);
router.get('/:bookingId', getBookingById);
router.get('/:bookingId/voucher', downloadVoucher);
router.get('/:bookingId/refund', getRefundDetails);
router.post('/:bookingId/cancel', cancelBooking);
router.post('/:bookingId/review', reviewBooking);

export default router;
