import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Calendar,
  Clock,
  Users,
  CheckCircle2,
  Award,
  XCircle,
  AlertCircle,
  RotateCcw,
  ArrowRight,
  Download,
  Headset,
  Star,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../services/api';
import Loader from '../../components/common/Loader';
import './MyBookings.css';

const STATUS_META = {
  confirmed: {
    label: 'Confirmed',
    className: 'badge-confirmed',
    Icon: CheckCircle2,
  },
  ongoing: {
    label: 'Ongoing',
    className: 'badge-confirmed',
    Icon: CheckCircle2,
  },
  completed: {
    label: 'Completed',
    className: 'badge-completed',
    Icon: Award,
  },
  cancelled: {
    label: 'Cancelled',
    className: 'badge-cancelled',
    Icon: XCircle,
  },
  cancellation_requested: {
    label: 'Cancellation Requested',
    className: 'badge-pending',
    Icon: AlertCircle,
  },
  pending_payment: {
    label: 'Pending payment',
    className: 'badge-pending',
    Icon: AlertCircle,
  },
  payment_pending: {
    label: 'Payment Pending',
    className: 'badge-pending',
    Icon: AlertCircle,
  },
  payment_failed: {
    label: 'Payment Failed',
    className: 'badge-cancelled',
    Icon: XCircle,
  },
  draft: {
    label: 'Incomplete Draft',
    className: 'badge-pending',
    Icon: AlertCircle,
  },
  refunded: {
    label: 'Refunded',
    className: 'badge-refunded',
    Icon: RotateCcw,
  },
};

const formatDateRange = (start, end) => {
  if (!start || !end) return '';
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return '';
  const sameMonth = s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
  if (sameMonth) {
    return `${String(s.getUTCDate()).padStart(2, '0')}–${String(e.getUTCDate()).padStart(2, '0')} ${e.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
  }
  return `${s.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })} – ${e.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
};

const formatTravellers = (b) => {
  const parts = [`${b.adultsCount} Adult${b.adultsCount > 1 ? 's' : ''}`];
  if (b.childrenCount > 0) parts.push(`${b.childrenCount} Child${b.childrenCount > 1 ? 'ren' : ''}`);
  if (b.infantsCount > 0) parts.push(`${b.infantsCount} Infant${b.infantsCount > 1 ? 's' : ''}`);
  return parts.join(', ');
};

const formatCurrency = (amount, currency = 'INR') => {
  if (currency === 'INR') {
    return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
  }
  return `${currency} ${Number(amount || 0).toLocaleString('en-IN')}`;
};

const MyBookings = () => {
  const navigate = useNavigate();

  const [bookings, setBookings] = useState([]);
  const [counts, setCounts] = useState({
    all: 0,
    upcoming: 0,
    completed: 0,
    cancelled: 0,
  });
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Action Modals
  const [cancelModal, setCancelModal] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [refundModal, setRefundModal] = useState(null);

  const [reviewModal, setReviewModal] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchBookings = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/bookings', {
        params: { status: activeTab, search: searchQuery.trim() },
        signal,
      });
      setBookings(res.data?.data?.bookings || []);
      if (res.data?.data?.counts) {
        setCounts(res.data.data.counts);
      }
    } catch (err) {
      if (err.name !== 'CanceledError') {
        setError(err.message || 'Unable to load your bookings.');
      }
    } finally {
      setLoading(false);
    }
  }, [activeTab, searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchBookings(controller.signal);
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchBookings]);

  const handleDownloadVoucher = async (booking, type = 'receipt') => {
    try {
      const bookingRef = encodeURIComponent(booking.id || booking.bookingCode);
      const safeCode = String(booking.bookingCode || booking.id || 'VOYANTRA').replace(/\//g, '-');
      const res = await api.get(`/bookings/${bookingRef}/voucher?type=${type}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${safeCode}-${type === 'itinerary' ? 'Itinerary' : 'Receipt'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success(type === 'itinerary' ? 'Itinerary PDF downloaded.' : 'Receipt PDF downloaded.');
    } catch (err) {
      toast.error(err.message || 'Unable to download PDF.');
    }
  };

  const openCancelQuote = async (booking) => {
    try {
      const res = await api.post(`/bookings/${booking.bookingCode}/cancel`, {
        previewOnly: true,
      });
      setCancelReason('');
      setCancelModal(res.data?.data);
    } catch (err) {
      toast.error(err.message || 'Unable to fetch cancellation policy.');
    }
  };

  const confirmCancellation = async () => {
    if (!cancelModal) return;
    setCancelling(true);
    try {
      await api.post(`/bookings/${cancelModal.bookingCode}/cancel`, {
        reason: cancelReason,
        previewOnly: false,
      });
      toast.success(`Booking ${cancelModal.bookingCode} cancelled.`);
      setCancelModal(null);
      fetchBookings();
    } catch (err) {
      toast.error(err.message || 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  };

  const openRefundDetails = async (booking) => {
    try {
      const res = await api.get(`/bookings/${booking.bookingCode}/refund`);
      setRefundModal(res.data?.data);
    } catch (err) {
      toast.error(err.message || 'Unable to fetch refund details.');
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewModal) return;
    setSubmittingReview(true);
    try {
      await api.post(`/bookings/${reviewModal.bookingCode}/review`, {
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
      toast.success('Thank you for sharing your review!');
      setReviewModal(null);
      setReviewTitle('');
      setReviewComment('');
    } catch (err) {
      toast.error(err.message || 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const tabs = [
    { key: 'all', label: `All (${counts.all || 0})` },
    { key: 'upcoming', label: `Upcoming (${counts.upcoming || 0})` },
    { key: 'completed', label: `Completed (${counts.completed || 0})` },
    { key: 'cancelled', label: `Cancelled (${counts.cancelled || 0})` },
  ];

  return (
    <div className="my-bookings-page">
      <div className="voyantra-container">
        {/* Breadcrumb */}
        <nav className="bookings-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <span aria-current="page">My bookings</span>
        </nav>

        {/* Header + Search */}
        <div className="bookings-header-row">
          <div className="bookings-title-block">
            <h1>My bookings</h1>
            <svg
              width="86"
              height="8"
              viewBox="0 0 86 8"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M2 5.5C26 1.5 60 1.5 84 5.5"
                stroke="#D58A12"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="bookings-search-box">
            <Search size={18} className="bookings-search-icon" />
            <input
              type="search"
              placeholder="Search by trip or booking ID"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search by trip or booking ID"
            />
          </div>
        </div>

        {/* Status Tabs */}
        <div className="bookings-tabs-bar" role="tablist" aria-label="Booking status filters">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`bookings-tab-btn ${activeTab === tab.key ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        {loading ? (
          <Loader message="Loading your bookings..." />
        ) : error ? (
          <div className="bookings-state-card">
            <p className="bookings-error-text">{error}</p>
            <button type="button" className="btn-teal" onClick={() => fetchBookings()}>
              Try again
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="bookings-empty-card">
            <svg
              width="96"
              height="96"
              viewBox="0 0 96 96"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <circle cx="48" cy="48" r="44" fill="#FFF0C9" fillOpacity="0.65" />
              <path
                d="M28 58L48 26L68 58H28Z"
                stroke="#005B59"
                strokeWidth="2.2"
                strokeLinejoin="round"
                fill="#FFFFFF"
              />
              <circle cx="62" cy="32" r="6" stroke="#D58A12" strokeWidth="2" />
              <path
                d="M22 66C30 62 39 62 48 66C57 70 66 70 74 66"
                stroke="#005B59"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <h2>Your next adventure awaits</h2>
            <p>You haven&apos;t booked a trip yet.</p>
            <Link to="/tour-packages" className="btn-teal">
              <span>Explore tour packages</span>
              <ArrowRight size={17} />
            </Link>
          </div>
        ) : (
          <div className="bookings-list">
            {bookings.map((booking) => {
              const normalizedStatus = String(booking.status || '').toLowerCase();
              const meta = STATUS_META[normalizedStatus] || STATUS_META.confirmed;
              const StatusIcon = meta.Icon;

              return (
                <article key={booking.id || booking.bookingCode} className="booking-card">
                  <div className="booking-card-media">
                    <img
                      src={booking.packageImage || '/images/packages/ladakh-by-road.jpg'}
                      alt={booking.packageTitle}
                      loading="lazy"
                    />
                  </div>

                  <div className="booking-card-info">
                    <h2 className="booking-card-title">{booking.packageTitle}</h2>

                    <div className="booking-meta-list">
                      <span className="booking-meta-item">
                        <Calendar size={15} />
                        <span>{formatDateRange(booking.startDate, booking.endDate)}</span>
                      </span>
                      <span className="booking-meta-item">
                        <Clock size={15} />
                        <span>
                          {booking.durationDays} Days / {booking.durationNights} Nights
                        </span>
                      </span>
                      <span className="booking-meta-item">
                        <Users size={15} />
                        <span>{formatTravellers(booking)}</span>
                      </span>
                    </div>

                    <p className="booking-id-line">
                      Booking ID: <strong>{booking.bookingCode}</strong>
                      {['confirmed', 'ongoing'].includes(normalizedStatus) && (
                        <span style={{ marginLeft: 10, fontSize: '0.8rem', color: '#00484b' }}>
                          {booking.guideAssignment?.assigned && booking.guideAssignment?.notifiedAt
                            ? `· Guide: ${booking.guideAssignment.guideName}`
                            : '· Local guide details emailed 2 days before departure'}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="booking-card-right">
                    <div className="booking-price-status">
                      <div className="booking-total-amount">
                        <span>Total</span>
                        <strong>{formatCurrency(booking.totalAmount, booking.currency)}</strong>
                      </div>
                      <span className={`booking-status-badge ${meta.className}`}>
                        <StatusIcon size={14} />
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    <div className="booking-actions-row">
                      {['confirmed', 'ongoing'].includes(normalizedStatus) && (
                        <>
                          <Link
                            to={`/my-bookings/${encodeURIComponent(booking.id || booking.bookingCode)}`}
                            className="btn-teal booking-action-btn"
                          >
                            <span>View booking</span>
                            <ArrowRight size={15} />
                          </Link>
                          <button
                            type="button"
                            className="btn-outline-teal booking-action-btn"
                            onClick={() => handleDownloadVoucher(booking, 'receipt')}
                          >
                            <Download size={15} />
                            <span>Receipt PDF</span>
                          </button>
                          <button
                            type="button"
                            className="btn-outline-teal booking-action-btn"
                            onClick={() => handleDownloadVoucher(booking, 'itinerary')}
                          >
                            <Download size={15} />
                            <span>Itinerary PDF</span>
                          </button>
                          <button
                            type="button"
                            className="booking-text-danger-btn"
                            onClick={() => openCancelQuote(booking)}
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {['pending_payment', 'payment_pending', 'payment_failed', 'draft'].includes(
                        normalizedStatus
                      ) && (
                        <>
                          {booking.draftId ? (
                            <button
                              type="button"
                              className="btn-teal booking-action-btn"
                              onClick={() => {
                                try {
                                  sessionStorage.setItem('voyantra_active_booking_draft_id', booking.draftId);
                                  sessionStorage.removeItem('voyantra_last_confirmed_booking_code');
                                } catch {
                                  // Ignore storage errors
                                }
                                navigate('/booking/traveller-details');
                              }}
                            >
                              <span>Resume booking</span>
                              <ArrowRight size={15} />
                            </button>
                          ) : (
                            <Link
                              to={`/my-bookings/${booking.bookingCode}`}
                              className="btn-teal booking-action-btn"
                            >
                              <span>View booking</span>
                              <ArrowRight size={15} />
                            </Link>
                          )}
                          <button
                            type="button"
                            className="booking-text-danger-btn"
                            onClick={() => openCancelQuote(booking)}
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {normalizedStatus === 'completed' && (
                        <>
                          <button
                            type="button"
                            className="btn-teal booking-action-btn"
                            onClick={() =>
                              navigate(
                                booking.packageSlug
                                  ? `/tour-packages/${booking.packageSlug}?rebook=1`
                                  : '/tour-packages'
                              )
                            }
                          >
                            Book again
                          </button>
                          <button
                            type="button"
                            className="btn-outline-teal booking-action-btn"
                            onClick={() => setReviewModal(booking)}
                          >
                            Write review
                          </button>
                          <Link
                            to={`/my-bookings/${booking.bookingCode}`}
                            className="booking-text-link"
                          >
                            View details
                          </Link>
                        </>
                      )}

                      {['cancelled', 'refunded'].includes(normalizedStatus) && (
                        <>
                          <button
                            type="button"
                            className="btn-outline-teal booking-action-btn"
                            onClick={() => openRefundDetails(booking)}
                          >
                            View refund
                          </button>
                          <Link
                            to={`/my-bookings/${booking.bookingCode}`}
                            className="btn-teal booking-action-btn"
                          >
                            View details
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Support Banner */}
        <div className="bookings-support-banner">
          <div className="support-banner-left">
            <div className="support-icon-circle">
              <Headset size={22} />
            </div>
            <div>
              <h3>Need help with a booking?</h3>
              <p>Our travel specialists are available for itinerary changes, vouchers, and refunds.</p>
            </div>
          </div>
          <Link to="/contact" className="btn-teal support-banner-btn">
            <span>Contact support</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>

      {/* Cancel Booking Modal */}
      {cancelModal && (
        <div className="booking-modal-backdrop" onClick={() => setCancelModal(null)}>
          <div className="booking-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="booking-modal-close"
              onClick={() => setCancelModal(null)}
              aria-label="Close modal"
            >
              <X size={18} />
            </button>
            <h3>Cancel booking {cancelModal.bookingCode}</h3>
            <p className="booking-modal-sub">{cancelModal.packageTitle}</p>

            <div className="cancel-quote-box">
              <div>
                <span>Total Paid</span>
                <strong>{formatCurrency(cancelModal.totalAmount, cancelModal.currency)}</strong>
              </div>
              <div>
                <span>Cancellation Fee ({cancelModal.feePercent}%)</span>
                <strong>{formatCurrency(cancelModal.cancellationFee, cancelModal.currency)}</strong>
              </div>
              <div className="cancel-refund-highlight">
                <span>Estimated Refund</span>
                <strong>{formatCurrency(cancelModal.estimatedRefund, cancelModal.currency)}</strong>
              </div>
            </div>

            <textarea
              className="booking-modal-textarea"
              placeholder="Reason for cancellation (optional)"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />

            <div className="booking-modal-actions">
              <button
                type="button"
                className="btn-outline-teal"
                onClick={() => setCancelModal(null)}
              >
                Keep booking
              </button>
              <button
                type="button"
                className="btn-danger-solid"
                disabled={cancelling}
                onClick={confirmCancellation}
              >
                {cancelling ? 'Cancelling...' : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Refund Modal */}
      {refundModal && (
        <div className="booking-modal-backdrop" onClick={() => setRefundModal(null)}>
          <div className="booking-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="booking-modal-close"
              onClick={() => setRefundModal(null)}
              aria-label="Close modal"
            >
              <X size={18} />
            </button>
            <h3>Refund status — {refundModal.bookingCode}</h3>
            <p className="booking-modal-sub">{refundModal.packageTitle}</p>

            {refundModal.refund ? (
              <div className="cancel-quote-box">
                <div>
                  <span>Refund Status</span>
                  <strong style={{ textTransform: 'capitalize' }}>
                    {refundModal.refund.status}
                  </strong>
                </div>
                <div>
                  <span>Original Amount</span>
                  <strong>
                    {formatCurrency(refundModal.refund.original_amount, refundModal.refund.currency)}
                  </strong>
                </div>
                <div>
                  <span>Cancellation Fee</span>
                  <strong>
                    {formatCurrency(refundModal.refund.cancellation_fee, refundModal.refund.currency)}
                  </strong>
                </div>
                <div className="cancel-refund-highlight">
                  <span>Refund Amount</span>
                  <strong>
                    {formatCurrency(refundModal.refund.refund_amount, refundModal.refund.currency)}
                  </strong>
                </div>
              </div>
            ) : (
              <p className="booking-modal-empty-note">
                No refund transaction has been recorded for this booking yet (Payment status:{' '}
                <strong>{refundModal.paymentStatus}</strong>).
              </p>
            )}
          </div>
        </div>
      )}

      {/* Write Review Modal */}
      {reviewModal && (
        <div className="booking-modal-backdrop" onClick={() => setReviewModal(null)}>
          <div className="booking-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="booking-modal-close"
              onClick={() => setReviewModal(null)}
              aria-label="Close modal"
            >
              <X size={18} />
            </button>
            <h3>Review {reviewModal.packageTitle}</h3>
            <form onSubmit={handleReviewSubmit} className="review-modal-form">
              <div className="review-stars-row">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className={`review-star-btn ${star <= reviewRating ? 'is-filled' : ''}`}
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star size={22} fill={star <= reviewRating ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Headline (e.g., Unforgettable houseboat stay)"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                required
              />
              <textarea
                rows={4}
                placeholder="Share your experience with stays, transfers, and local guides..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                required
              />
              <button type="submit" className="btn-teal" disabled={submittingReview}>
                {submittingReview ? 'Submitting...' : 'Submit review'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyBookings;
