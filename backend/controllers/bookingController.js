import * as bookingService from '../services/bookingService.js';

export const listBookings = async (req, res, next) => {
  try {
    const data = await bookingService.getUserBookings({
      userId: req.user.id,
      status: req.query.status,
      search: req.query.search,
      sort: req.query.sort,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const getBookingById = async (req, res, next) => {
  try {
    const booking = await bookingService.getBookingDetails({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      allowAdmin: req.user.role === 'super_admin',
    });

    return res.status(200).json({
      success: true,
      data: booking,
    });
  } catch (error) {
    next(error);
  }
};

export const downloadVoucher = async (req, res, next) => {
  try {
    const type = req.query.type === 'itinerary' ? 'itinerary' : 'receipt';
    const { buffer, filename } = await bookingService.generateBookingVoucherPdf({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      type,
      allowAdmin: req.user.role === 'super_admin',
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename || `voyantra-${encodeURIComponent(req.params.bookingId)}-${type}.pdf`}"`
    );
    return res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
};

export const getRefundDetails = async (req, res, next) => {
  try {
    const refund = await bookingService.getBookingRefund({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      allowAdmin: req.user.role === 'super_admin',
    });

    return res.status(200).json({
      success: true,
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};

export const cancelBooking = async (req, res, next) => {
  try {
    const result = await bookingService.cancelBooking({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      reason: req.body?.reason,
      allowAdmin: req.user.role === 'super_admin',
    });

    return res.status(200).json({
      success: true,
      message: 'Booking cancelled and refund initiated.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const reviewBooking = async (req, res, next) => {
  try {
    const result = await bookingService.submitBookingReview({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      rating: req.body?.rating,
      comment: req.body?.comment,
    });

    return res.status(201).json({
      success: true,
      message: 'Review submitted successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const saveDraftTravellers = async (req, res, next) => {
  try {
    const data = await bookingService.saveCheckoutTravellers({
      userId: req.user.id,
      draftId: req.params.draftId,
      travellers: req.body?.travellers,
    });

    return res.status(200).json({
      success: true,
      message: 'Traveller details saved.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const uploadDraftDocument = async (req, res, next) => {
  try {
    const data = await bookingService.uploadCheckoutDocument({
      userId: req.user.id,
      draftId: req.params.draftId,
      travellerIndex: Number(req.body?.travellerIndex ?? req.params.travellerIndex ?? 0),
      docType: req.body?.docType,
      side: req.body?.side || 'front',
      file: req.file,
      metadata: req.body || {},
    });

    return res.status(200).json({
      success: true,
      message: 'Document uploaded and validated.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const removeDraftDocument = async (req, res, next) => {
  try {
    const data = await bookingService.removeCheckoutDocument({
      userId: req.user.id,
      draftId: req.params.draftId,
      travellerIndex: Number(req.params.travellerIndex ?? req.body?.travellerIndex ?? 0),
      side: req.params.side || req.body?.side || 'front',
    });

    return res.status(200).json({
      success: true,
      message: 'Document removed.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const applyDraftCoupon = async (req, res, next) => {
  try {
    const data = await bookingService.applyCheckoutCoupon({
      userId: req.user.id,
      draftId: req.params.draftId,
      couponCode: req.body?.couponCode,
    });

    return res.status(200).json({
      success: true,
      message: data.couponApplied ? 'Promo code applied.' : 'Promo code removed.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const acceptDraftTerms = async (req, res, next) => {
  try {
    const data = await bookingService.acceptCheckoutTerms({
      userId: req.user.id,
      draftId: req.params.draftId,
      accepted: req.body?.accepted,
      policyVersion: req.body?.policyVersion,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const createDraftPaymentOrder = async (req, res, next) => {
  try {
    const data = await bookingService.createRazorpayOrderForDraft({
      userId: req.user.id,
      draftId: req.params.draftId,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyDraftPayment = async (req, res, next) => {
  try {
    const data = await bookingService.verifyRazorpayPaymentAndConfirm({
      userId: req.user.id,
      draftId: req.params.draftId,
      razorpayOrderId: req.body?.razorpayOrderId || req.body?.razorpay_order_id,
      razorpayPaymentId: req.body?.razorpayPaymentId || req.body?.razorpay_payment_id,
      razorpaySignature: req.body?.razorpaySignature || req.body?.razorpay_signature,
    });

    return res.status(200).json({
      success: true,
      message: 'Payment verified and booking confirmed.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const razorpayWebhook = async (req, res, next) => {
  try {
    const result = await bookingService.handleRazorpayWebhook(
      req.rawBody,
      req.headers['x-razorpay-signature']
    );
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const getDraftPaymentStatus = async (req, res, next) => {
  try {
    const data = await bookingService.getCheckoutPaymentStatus({
      userId: req.user.id,
      draftId: req.params.draftId,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const adminListBookings = async (req, res, next) => {
  try {
    const data = await bookingService.adminGetBookingsSummary({
      status: req.query.status,
      paymentStatus: req.query.paymentStatus,
      search: req.query.search,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const adminAssignGuide = async (req, res, next) => {
  try {
    const data = await bookingService.adminAssignGuide({
      adminUserId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      guideName: req.body?.guideName,
      guidePhone: req.body?.guidePhone,
      pickupLocation: req.body?.pickupLocation,
      pickupTime: req.body?.pickupTime,
      vehicleInfo: req.body?.vehicleInfo,
      specialInstructions: req.body?.specialInstructions,
    });

    return res.status(200).json({
      success: true,
      message: data.notificationSentImmediately
        ? 'Local guide assigned and traveller notified.'
        : 'Local guide assigned. Notification scheduled for 2 days prior to departure.',
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const adminCancelBooking = async (req, res, next) => {
  try {
    const data = await bookingService.cancelBooking({
      userId: req.user.id,
      bookingIdOrCode: req.params.bookingId,
      reason: req.body?.reason,
      allowAdmin: true,
    });

    return res.status(200).json({
      success: true,
      message: 'Booking cancelled and refund initiated.',
      data,
    });
  } catch (error) {
    next(error);
  }
};
