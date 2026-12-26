import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Headset,
  MapPin,
  ShieldAlert,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../services/api';
import Loader from '../../components/common/Loader';
import './BookingDetails.css';

const formatFmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const BookingDetails = () => {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loadedId, setLoadedId] = useState('');
  const [error, setError] = useState('');
  const loading = loadedId !== bookingId;

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(`/bookings/${encodeURIComponent(bookingId)}`, { signal: controller.signal })
      .then((res) => {
        setError('');
        setBooking(res.data?.data || null);
      })
      .catch((err) => {
        if (err.name !== 'CanceledError') {
          setError(err.message || 'Unable to load booking details.');
        }
      })
      .finally(() => setLoadedId(bookingId));

    return () => controller.abort();
  }, [bookingId]);

  const handlePdfDownload = async (type = 'receipt') => {
    if (!booking) return;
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

  if (loading) return <Loader fullPage message="Loading booking details..." />;

  if (error || !booking) {
    return (
      <div className="voyantra-container page-section-pad">
        <div className="page-card-surface">
          <h2>Booking unavailable</h2>
          <p>{error || 'We could not find this booking.'}</p>
          <Link to="/my-bookings" className="btn-teal" style={{ marginTop: 16 }}>
            <ArrowLeft size={16} /> Back to My bookings
          </Link>
        </div>
      </div>
    );
  }

  const pricing = booking.pricingBreakdown || {};
  const additionalCharges =
    Number(pricing.roomUpgradeCost || 0) +
    Number(pricing.vehicleUpgradeCost || 0) +
    Number(pricing.activitiesCost || 0);
  const selectedRooms =
    booking.hotelSnapshot && typeof booking.hotelSnapshot === 'object'
      ? Object.entries(booking.hotelSnapshot)
      : [];
  const itineraryList =
    (Array.isArray(booking.itinerarySnapshot) && booking.itinerarySnapshot.length
      ? booking.itinerarySnapshot
      : booking.itinerary) || [];
  const activitiesByDay = booking.customization?.selectedActivitiesByDay || {};
  const addedActivities = Object.values(activitiesByDay).flat().filter(Boolean);

  return (
    <div className="booking-details-page">
      <div className="voyantra-container">
        <Link to="/my-bookings" className="details-back-link">
          <ArrowLeft size={16} />
          <span>Back to My bookings</span>
        </Link>

        <div className="details-hero-card">
          <div className="details-hero-info">
            <span className="details-code-chip">Booking ID: {booking.bookingCode}</span>
            <h1>{booking.packageTitle}</h1>
            <div className="details-meta-row">
              {booking.destination && (
                <span>
                  <MapPin size={15} /> {booking.destination}
                </span>
              )}
              <span>
                <Calendar size={15} /> {formatFmtDate(booking.startDate)} – {formatFmtDate(booking.endDate)}
              </span>
              <span>
                <Clock size={15} /> {booking.durationDays} Days / {booking.durationNights} Nights
              </span>
              <span>
                <Users size={15} /> {booking.adultsCount} Adults
                {booking.childrenCount > 0 ? `, ${booking.childrenCount} Children` : ''}
              </span>
            </div>
          </div>

          {['confirmed', 'ongoing', 'completed'].includes(String(booking.status || '').toLowerCase()) && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn-outline-teal" onClick={() => handlePdfDownload('receipt')}>
                <Download size={16} />
                <span>Receipt PDF</span>
              </button>
              <button type="button" className="btn-teal" onClick={() => handlePdfDownload('itinerary')}>
                <FileText size={16} />
                <span>Itinerary PDF</span>
              </button>
            </div>
          )}
        </div>

        <div className="details-grid">
          <div className="details-main-col">
            <section className="details-section-card">
              <h2>Trip, Stay &amp; Travellers</h2>
              <div className="payment-rows">
                <div>
                  <span>Travellers</span>
                  <strong>
                    {(booking.travellers || [])
                      .map((t) => t.fullName || t.full_name)
                      .filter(Boolean)
                      .join(', ') || `${booking.adultsCount} Adults`}
                  </strong>
                </div>
                <div>
                  <span>Vehicle &amp; Transfers</span>
                  <strong>
                    {booking.transfersSnapshot ||
                      booking.customization?.selectedVehicleId ||
                      booking.transfers ||
                      'Included as per package'}
                  </strong>
                </div>
                {selectedRooms.length > 0 && (
                  <div>
                    <span>Selected Rooms</span>
                    <strong>{selectedRooms.map(([k, v]) => `${k}: ${v}`).join(' · ')}</strong>
                  </div>
                )}
                {addedActivities.length > 0 && (
                  <div>
                    <span>Customized Activities</span>
                    <strong>{addedActivities.map((a) => a.name).join(', ')}</strong>
                  </div>
                )}
                <div>
                  <span>Local Guide Assignment</span>
                  <strong>
                    {booking.guideDetailsReleased && booking.guideInfo
                      ? `${booking.guideInfo.guideName} (${booking.guideInfo.guidePhone})`
                      : 'Guide details will be shared via email 2 days before departure'}
                  </strong>
                </div>
              </div>
            </section>

            <section className="details-section-card">
              <h2>Itinerary</h2>
              {itineraryList.length ? (
                <ol className="details-itinerary-list">
                  {itineraryList.map((day, idx) => (
                    <li key={idx}>
                      <strong>
                        Day {day.dayNumber || day.day || idx + 1}: {day.title}
                      </strong>
                      {(day.description || day.morning) && (
                        <p>{day.description || `${day.morning || ''} ${day.afternoon || ''}`}</p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>Your complete customized itinerary is available via the Itinerary PDF download above.</p>
              )}
            </section>

            <section className="details-section-card">
              <h2>
                <ShieldAlert size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Cancellation Policy &amp; Support
              </h2>
              <p>
                {booking.cancellationPolicy ||
                  'Free cancellation up to 14 days before departure. 25% fee between 7–13 days; 50% fee within 7 days.'}
              </p>
              <Link to="/contact" className="btn-outline-teal" style={{ marginTop: 12, display: 'inline-flex' }}>
                <Headset size={15} /> Contact Support
              </Link>
            </section>
          </div>

          <aside className="details-side-col">
            <section className="details-section-card">
              <h2>
                <CreditCard size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Payment Breakdown
              </h2>
              <div className="payment-rows">
                <div>
                  <span>Base Package</span>
                  <strong>₹{Number(booking.baseAmount || 0).toLocaleString('en-IN')}</strong>
                </div>
                {additionalCharges > 0 && (
                  <div>
                    <span>Customizations &amp; Upgrades</span>
                    <strong>₹{additionalCharges.toLocaleString('en-IN')}</strong>
                  </div>
                )}
                {booking.discountAmount > 0 && (
                  <div>
                    <span>Discount</span>
                    <strong>-₹{Number(booking.discountAmount).toLocaleString('en-IN')}</strong>
                  </div>
                )}
                <div>
                  <span>GST (5%)</span>
                  <strong>₹{Number(booking.taxesAmount || 0).toLocaleString('en-IN')}</strong>
                </div>
                <div className="payment-total-row">
                  <span>Total Paid</span>
                  <strong>₹{Number(booking.totalAmount || 0).toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span>Payment Status</span>
                  <strong style={{ color: '#16845b', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={14} />
                    {String(booking.paymentStatus || 'PAID').toUpperCase() === 'PAID'
                      ? 'Paid in Full'
                      : String(booking.paymentStatus || '').replace('_', ' ')}
                  </strong>
                </div>
                {booking.razorpayPaymentId && (
                  <div>
                    <span>Payment ID</span>
                    <strong style={{ overflowWrap: 'anywhere' }}>{booking.razorpayPaymentId}</strong>
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default BookingDetails;
