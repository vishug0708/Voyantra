import mongoose, {
  Booking,
  Payment,
  Refund,
  Review,
} from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';

const formatBookingSummary = (doc) => ({
  id: doc.legacyId || String(doc._id),
  bookingCode: doc.bookingCode,
  packageId: doc.legacyPackageId || doc.packageKey || String(doc.packageId || ''),
  packageTitle: doc.packageTitleSnapshot,
  packageSlug: doc.packageSlugSnapshot,
  packageImage: doc.packageImageSnapshot,
  destination: doc.destinationSnapshot,
  agencyName: doc.agencyNameSnapshot,
  startDate: doc.startDate,
  endDate: doc.endDate,
  durationDays: doc.durationDays,
  durationNights: doc.durationNights,
  adultsCount: doc.adultsCount,
  childrenCount: doc.childrenCount,
  infantsCount: doc.infantsCount,
  baseAmount: Number(doc.baseAmount),
  taxesAmount: Number(doc.taxesAmount),
  discountAmount: Number(doc.discountAmount),
  totalAmount: Number(doc.totalAmount),
  currency: doc.currency || 'INR',
  status: doc.status,
  paymentStatus: doc.paymentStatus,
  cancellationReason: doc.cancellationReason,
  cancelledAt: doc.cancelledAt,
  createdAt: doc.createdAt,
});

const findOwnedBooking = async (userId, bookingIdOrCode) => {
  const raw = String(bookingIdOrCode || '').trim();
  const query = { userId, isActive: true };

  if (mongoose.Types.ObjectId.isValid(raw)) {
    query._id = raw;
  } else if (/^\d+$/.test(raw)) {
    query.legacyId = Number(raw);
  } else {
    query.bookingCode = raw;
  }

  const booking = await Booking.findOne(query);
  if (!booking) {
    throw new AppError('Booking not found.', 404);
  }
  return booking;
};

export const getUserBookings = async ({ userId, status = 'all', search = '' }) => {
  const allDocs = await Booking.find({ userId, isActive: true })
    .sort({ startDate: -1, createdAt: -1 })
    .lean();

  const counts = {
    all: allDocs.length,
    upcoming: 0,
    completed: 0,
    cancelled: 0,
    pending_payment: 0,
    ongoing: 0,
  };

  for (const doc of allDocs) {
    if (['confirmed', 'ongoing', 'pending_payment'].includes(doc.status)) {
      counts.upcoming += 1;
    }
    if (doc.status === 'completed') counts.completed += 1;
    if (['cancelled', 'refunded'].includes(doc.status)) counts.cancelled += 1;
    if (doc.status === 'pending_payment') counts.pending_payment += 1;
    if (doc.status === 'ongoing') counts.ongoing += 1;
  }

  const normalizedStatus = String(status || 'all').toLowerCase();
  const normalizedSearch = String(search || '').trim().toLowerCase();

  const filtered = allDocs.filter((doc) => {
    let matchesStatus = true;
    if (normalizedStatus === 'upcoming') {
      matchesStatus = ['confirmed', 'ongoing', 'pending_payment'].includes(doc.status);
    } else if (normalizedStatus === 'completed') {
      matchesStatus = doc.status === 'completed';
    } else if (normalizedStatus === 'cancelled') {
      matchesStatus = ['cancelled', 'refunded'].includes(doc.status);
    } else if (['pending_payment', 'ongoing'].includes(normalizedStatus)) {
      matchesStatus = doc.status === normalizedStatus;
    }

    if (!matchesStatus) return false;
    if (!normalizedSearch) return true;

    return (
      String(doc.bookingCode || '').toLowerCase().includes(normalizedSearch) ||
      String(doc.packageTitleSnapshot || '').toLowerCase().includes(normalizedSearch) ||
      String(doc.destinationSnapshot || '').toLowerCase().includes(normalizedSearch)
    );
  });

  return {
    counts,
    bookings: filtered.map(formatBookingSummary),
  };
};

export const getBookingDetails = async ({ userId, bookingIdOrCode }) => {
  const doc = await findOwnedBooking(userId, bookingIdOrCode);
  const [payments, refund, review] = await Promise.all([
    Payment.find({ bookingId: doc._id, userId }).sort({ createdAt: -1 }).lean(),
    Refund.findOne({ bookingId: doc._id, userId }).sort({ createdAt: -1 }).lean(),
    Review.findOne({ bookingId: doc._id, userId }).lean(),
  ]);

  return {
    ...formatBookingSummary(doc),
    inclusions: doc.inclusionsSnapshot || [],
    itinerary: doc.itinerarySnapshot || [],
    hotel: doc.hotelSnapshot || null,
    roomType: doc.roomTypeSnapshot,
    transfers: doc.transfersSnapshot,
    cancellationPolicy: doc.cancellationPolicySnapshot,
    travellers: doc.travellers || [],
    items: doc.items || [],
    payments,
    refund: refund || null,
    review: review || null,
  };
};

export const getBookingRefund = async ({ userId, bookingIdOrCode }) => {
  const doc = await findOwnedBooking(userId, bookingIdOrCode);
  const refund = await Refund.findOne({ bookingId: doc._id, userId }).sort({ createdAt: -1 }).lean();

  return {
    bookingCode: doc.bookingCode,
    packageTitle: doc.packageTitleSnapshot,
    bookingStatus: doc.status,
    paymentStatus: doc.paymentStatus,
    refund: refund || null,
  };
};

const computeCancellationQuote = (booking) => {
  const start = new Date(booking.startDate);
  const now = new Date();
  const daysUntilTrip = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const total = Number(booking.totalAmount);

  let feePercent = 0;
  if (daysUntilTrip < 7) {
    feePercent = 50;
  } else if (daysUntilTrip < 14) {
    feePercent = 25;
  }

  const cancellationFee = Math.round((total * feePercent) / 100);
  const estimatedRefund = Math.max(0, total - cancellationFee);

  return {
    daysUntilTrip,
    feePercent,
    cancellationFee,
    estimatedRefund,
    currency: booking.currency || 'INR',
  };
};

export const cancelBooking = async ({ userId, bookingIdOrCode, reason = '', previewOnly = false }) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode);

  if (['cancelled', 'refunded'].includes(booking.status)) {
    throw new AppError('This booking has already been cancelled.', 400);
  }
  if (booking.status === 'completed') {
    throw new AppError('Completed bookings cannot be cancelled.', 400);
  }

  const quote = computeCancellationQuote(booking);
  if (previewOnly) {
    return {
      bookingCode: booking.bookingCode,
      packageTitle: booking.packageTitleSnapshot,
      totalAmount: Number(booking.totalAmount),
      ...quote,
    };
  }

  const nextPaymentStatus =
    booking.paymentStatus === 'paid' ? 'refund_initiated' : booking.paymentStatus;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      booking.status = 'cancelled';
      booking.paymentStatus = nextPaymentStatus;
      booking.cancellationReason = reason || 'Cancelled by traveller';
      booking.cancelledAt = new Date();
      await booking.save({ session });

      if (booking.paymentStatus === 'refund_initiated') {
        await Refund.create(
          [
            {
              bookingId: booking._id,
              userId,
              refundAmount: quote.estimatedRefund,
              currency: booking.currency || 'INR',
              reason: booking.cancellationReason,
              status: 'initiated',
            },
          ],
          { session }
        );
      }
    });
  } finally {
    await session.endSession();
  }

  return {
    bookingCode: booking.bookingCode,
    status: 'cancelled',
    paymentStatus: nextPaymentStatus,
    ...quote,
  };
};

export const submitBookingReview = async ({
  userId,
  bookingIdOrCode,
  rating,
  title,
  comment,
}) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode);
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new AppError('Rating must be between 1 and 5.', 400);
  }

  const review = await Review.findOneAndUpdate(
    { bookingId: booking._id },
    {
      $set: {
        userId,
        packageId: booking.packageId || null,
        rating: numericRating,
        title: title ? String(title).trim().slice(0, 140) : null,
        comment: comment ? String(comment).trim().slice(0, 1500) : null,
        isPublished: true,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  return review;
};

export default {
  getUserBookings,
  getBookingDetails,
  getBookingRefund,
  cancelBooking,
  submitBookingReview,
};
