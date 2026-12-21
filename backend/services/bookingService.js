import pool from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';

const parseJsonField = (val, fallback = null) => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
};

const formatBookingSummary = (row) => ({
  id: row.id,
  bookingCode: row.booking_code,
  packageId: row.package_id,
  packageTitle: row.package_title_snapshot,
  packageSlug: row.package_slug_snapshot,
  packageImage: row.package_image_snapshot,
  destination: row.destination_snapshot,
  agencyName: row.agency_name_snapshot,
  startDate: row.start_date,
  endDate: row.end_date,
  durationDays: row.duration_days,
  durationNights: row.duration_nights,
  adultsCount: row.adults_count,
  childrenCount: row.children_count,
  infantsCount: row.infants_count,
  baseAmount: Number(row.base_amount),
  taxesAmount: Number(row.taxes_amount),
  discountAmount: Number(row.discount_amount),
  totalAmount: Number(row.total_amount),
  currency: row.currency || 'INR',
  status: row.status,
  paymentStatus: row.payment_status,
  cancellationReason: row.cancellation_reason,
  cancelledAt: row.cancelled_at,
  createdAt: row.created_at,
});

const findOwnedBooking = async (userId, bookingIdOrCode) => {
  const isNumeric = /^\d+$/.test(String(bookingIdOrCode));
  const [rows] = await pool.query(
    `SELECT * FROM bookings
     WHERE user_id = ? AND is_active = 1 AND (${isNumeric ? 'id = ?' : 'booking_code = ?'})
     LIMIT 1`,
    [userId, isNumeric ? Number(bookingIdOrCode) : String(bookingIdOrCode)]
  );
  if (!rows.length) {
    throw new AppError('Booking not found.', 404);
  }
  return rows[0];
};

export const getTravellerBookings = async ({ userId, status = 'all', search = '' }) => {
  const [allRows] = await pool.query(
    `SELECT id, booking_code, package_id, package_title_snapshot, package_slug_snapshot,
            package_image_snapshot, destination_snapshot, agency_name_snapshot,
            start_date, end_date, duration_days, duration_nights,
            adults_count, children_count, infants_count,
            base_amount, taxes_amount, discount_amount, total_amount, currency,
            status, payment_status, cancellation_reason, cancelled_at, created_at
     FROM bookings
     WHERE user_id = ? AND is_active = 1
     ORDER BY start_date DESC, created_at DESC`,
    [userId]
  );

  const counts = {
    all: allRows.length,
    upcoming: 0,
    completed: 0,
    cancelled: 0,
    pending_payment: 0,
    ongoing: 0,
  };

  for (const row of allRows) {
    if (row.status === 'confirmed' || row.status === 'ongoing' || row.status === 'pending_payment') {
      counts.upcoming += 1;
    }
    if (row.status === 'completed') counts.completed += 1;
    if (row.status === 'cancelled' || row.status === 'refunded') counts.cancelled += 1;
    if (row.status === 'pending_payment') counts.pending_payment += 1;
    if (row.status === 'ongoing') counts.ongoing += 1;
  }

  const normalizedStatus = String(status || 'all').toLowerCase();
  const normalizedSearch = String(search || '').trim().toLowerCase();

  const filtered = allRows.filter((row) => {
    let matchesStatus = true;
    if (normalizedStatus === 'upcoming') {
      matchesStatus = ['confirmed', 'ongoing', 'pending_payment'].includes(row.status);
    } else if (normalizedStatus === 'completed') {
      matchesStatus = row.status === 'completed';
    } else if (normalizedStatus === 'cancelled') {
      matchesStatus = ['cancelled', 'refunded'].includes(row.status);
    } else if (normalizedStatus === 'pending_payment' || normalizedStatus === 'ongoing') {
      matchesStatus = row.status === normalizedStatus;
    }

    if (!matchesStatus) return false;

    if (normalizedSearch) {
      const haystack = [
        row.booking_code,
        row.package_title_snapshot,
        row.destination_snapshot,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    }

    return true;
  });

  return {
    bookings: filtered.map(formatBookingSummary),
    counts,
  };
};

export const getBookingDetails = async ({ userId, bookingIdOrCode }) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode);

  const [travellers] = await pool.query(
    `SELECT id, full_name, age, gender, traveller_type, is_lead
     FROM booking_travellers
     WHERE booking_id = ?
     ORDER BY is_lead DESC, id ASC`,
    [booking.id]
  );

  const [items] = await pool.query(
    `SELECT id, item_type, title, quantity, unit_price, total_price
     FROM booking_items
     WHERE booking_id = ?
     ORDER BY id ASC`,
    [booking.id]
  );

  const [payments] = await pool.query(
    `SELECT id, razorpay_order_id, razorpay_payment_id, amount, currency,
            payment_method, status, paid_at, created_at
     FROM payments
     WHERE booking_id = ?
     ORDER BY created_at DESC`,
    [booking.id]
  );

  const [refunds] = await pool.query(
    `SELECT id, razorpay_refund_id, original_amount, cancellation_fee,
            refund_amount, currency, status, reason, processed_at, created_at
     FROM refunds
     WHERE booking_id = ?
     ORDER BY created_at DESC`,
    [booking.id]
  );

  const [reviews] = await pool.query(
    `SELECT id, rating, title, comment, created_at
     FROM reviews
     WHERE booking_id = ? AND user_id = ?
     LIMIT 1`,
    [booking.id, userId]
  );

  return {
    ...formatBookingSummary(booking),
    inclusions: parseJsonField(booking.inclusions_snapshot, []),
    itinerary: parseJsonField(booking.itinerary_snapshot, []),
    hotel: parseJsonField(booking.hotel_snapshot, null),
    roomType: booking.room_type_snapshot,
    transfers: booking.transfers_snapshot,
    cancellationPolicy: booking.cancellation_policy_snapshot,
    travellers,
    items,
    payments,
    refund: refunds[0] || null,
    review: reviews[0] || null,
  };
};

export const getBookingRefund = async ({ userId, bookingIdOrCode }) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode);
  const [refunds] = await pool.query(
    `SELECT id, razorpay_refund_id, original_amount, cancellation_fee,
            refund_amount, currency, status, reason, processed_at, created_at
     FROM refunds
     WHERE booking_id = ? AND user_id = ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [booking.id, userId]
  );

  return {
    bookingCode: booking.booking_code,
    packageTitle: booking.package_title_snapshot,
    bookingStatus: booking.status,
    paymentStatus: booking.payment_status,
    refund: refunds[0] || null,
  };
};

const computeCancellationQuote = (booking) => {
  const start = new Date(booking.start_date);
  const now = new Date();
  const daysUntilTrip = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const total = Number(booking.total_amount);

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
      bookingCode: booking.booking_code,
      packageTitle: booking.package_title_snapshot,
      totalAmount: Number(booking.total_amount),
      ...quote,
    };
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const nextPaymentStatus =
      booking.payment_status === 'paid' ? 'refund_initiated' : booking.payment_status;

    await connection.query(
      `UPDATE bookings
       SET status = 'cancelled',
           payment_status = ?,
           cancellation_reason = ?,
           cancelled_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [nextPaymentStatus, reason || 'Cancelled by traveller', booking.id, userId]
    );

    let refundRecord = null;
    if (booking.payment_status === 'paid') {
      const [paymentRows] = await connection.query(
        `SELECT id FROM payments WHERE booking_id = ? AND status = 'captured' ORDER BY id DESC LIMIT 1`,
        [booking.id]
      );
      const paymentId = paymentRows[0]?.id || null;

      const [refundResult] = await connection.query(
        `INSERT INTO refunds (booking_id, payment_id, user_id, original_amount, cancellation_fee, refund_amount, currency, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          booking.id,
          paymentId,
          userId,
          Number(booking.total_amount),
          quote.cancellationFee,
          quote.estimatedRefund,
          booking.currency || 'INR',
          reason || 'Traveller cancellation',
        ]
      );
      refundRecord = {
        id: refundResult.insertId,
        originalAmount: Number(booking.total_amount),
        cancellationFee: quote.cancellationFee,
        refundAmount: quote.estimatedRefund,
        status: 'pending',
      };
    }

    await connection.commit();
    return {
      bookingCode: booking.booking_code,
      status: 'cancelled',
      paymentStatus: nextPaymentStatus,
      refund: refundRecord,
      ...quote,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

export const submitBookingReview = async ({ userId, bookingIdOrCode, rating, title, comment }) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode);
  if (booking.status !== 'completed') {
    throw new AppError('Reviews can only be submitted for completed bookings.', 400);
  }
  if (!booking.package_id) {
    throw new AppError('Associated package no longer exists for review.', 400);
  }

  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new AppError('Rating must be an integer between 1 and 5.', 400);
  }

  await pool.query(
    `INSERT INTO reviews (booking_id, package_id, user_id, rating, title, comment, is_verified, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1)
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), title = VALUES(title), comment = VALUES(comment)`,
    [booking.id, booking.package_id, userId, numericRating, title || null, comment || null]
  );

  return { bookingCode: booking.booking_code, rating: numericRating, title, comment };
};

const escapePdfText = (str) =>
  String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');

const buildSimplePdf = (lines) => {
  const contentLines = [
    'BT',
    '/F1 18 Tf',
    '50 760 Td',
    `(VOYANTRA - Travel Booking Voucher) Tj`,
    '/F1 10 Tf',
    '0 -20 Td',
    `(Your Journey, Your Way.) Tj`,
    '0 -25 Td',
  ];

  lines.forEach((line) => {
    contentLines.push(`/F1 11 Tf`);
    contentLines.push(`0 -18 Td`);
    contentLines.push(`(${escapePdfText(line)}) Tj`);
  });

  contentLines.push('ET');
  const streamContent = contentLines.join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return Buffer.from(pdf, 'utf8');
};

export const generateBookingVoucherPdf = async ({ userId, bookingIdOrCode }) => {
  const booking = await findOwnedBooking(userId, bookingIdOrCode);
  if (!['confirmed', 'ongoing', 'completed'].includes(booking.status)) {
    throw new AppError('Voucher is only available for confirmed or completed bookings.', 400);
  }

  const startStr = new Date(booking.start_date).toISOString().slice(0, 10);
  const endStr = new Date(booking.end_date).toISOString().slice(0, 10);

  const lines = [
    `Booking ID: ${booking.booking_code}`,
    `Package: ${booking.package_title_snapshot}`,
    `Destination: ${booking.destination_snapshot || 'Curated Escape'}`,
    `Travel Dates: ${startStr} to ${endStr}`,
    `Duration: ${booking.duration_days} Days / ${booking.duration_nights} Nights`,
    `Travellers: ${booking.adults_count} Adults, ${booking.children_count} Children, ${booking.infants_count} Infants`,
    `Agency: ${booking.agency_name_snapshot || 'Voyantra Partner Agency'}`,
    `Room Type: ${booking.room_type_snapshot || 'Standard Verified Stay'}`,
    `Transfers: ${booking.transfers_snapshot || 'Included as per itinerary'}`,
    `Total Paid: ${booking.currency || 'INR'} ${Number(booking.total_amount).toLocaleString('en-IN')}`,
    `Status: ${booking.status.toUpperCase()}`,
    `Issued by VOYANTRA - Verified Travel Platform`,
  ];

  const buffer = buildSimplePdf(lines);
  return {
    filename: `VOYANTRA-${booking.booking_code}.pdf`,
    buffer,
  };
};

export default {
  getTravellerBookings,
  getBookingDetails,
  getBookingRefund,
  cancelBooking,
  submitBookingReview,
  generateBookingVoucherPdf,
};
