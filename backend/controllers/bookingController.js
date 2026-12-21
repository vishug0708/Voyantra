import * as bookingService from '../services/bookingService.js';

export const listBookings = async (req, res, next) => {
  try {
    const { status = 'all', search = '' } = req.query;
    const data = await bookingService.getTravellerBookings({
      userId: req.user.id,
      status,
      search,
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getBookingById = async (req, res, next) => {
  try {
    const data = await bookingService.getBookingDetails({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const downloadVoucher = async (req, res, next) => {
  try {
    const { filename, buffer } = await bookingService.generateBookingVoucherPdf({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
};

export const getRefundDetails = async (req, res, next) => {
  try {
    const data = await bookingService.getBookingRefund({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const cancelBooking = async (req, res, next) => {
  try {
    const { reason = '', previewOnly = false } = req.body || {};
    const data = await bookingService.cancelBooking({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      reason,
      previewOnly: Boolean(previewOnly),
    });
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const reviewBooking = async (req, res, next) => {
  try {
    const { rating, title, comment } = req.body || {};
    const data = await bookingService.submitBookingReview({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      rating,
      title,
      comment,
    });
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export default {
  listBookings,
  getBookingById,
  downloadVoucher,
  getRefundDetails,
  cancelBooking,
  reviewBooking,
};
