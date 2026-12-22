import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Users,
  Download,
  Building2,
  BedDouble,
  Car,
  ShieldAlert,
  CreditCard,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../services/api';
import Loader from '../../components/common/Loader';
import './BookingDetails.css';

const BookingDetails = () => {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [loadedId, setLoadedId] = useState('');
  const [error, setError] = useState('');
  const loading = loadedId !== bookingId;

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(`/bookings/${bookingId}`, { signal: controller.signal })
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

  const handleVoucher = async () => {
    try {
      const res = await api.get(`/bookings/${booking.bookingCode}/voucher`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `VOYANTRA-${booking.bookingCode}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message || 'Voucher unavailable.');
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
              <span>
                <Calendar size={15} /> {new Date(booking.startDate).toLocaleDateString('en-IN')} –{' '}
                {new Date(booking.endDate).toLocaleDateString('en-IN')}
              </span>
              <span>
                <Clock size={15} /> {booking.durationDays} Days / {booking.durationNights} Nights
              </span>
              <span>
                <Users size={15} /> {booking.adultsCount} Adults
                {booking.childrenCount > 0 ? `, ${booking.childrenCount} Children` : ''}
                {booking.infantsCount > 0 ? `, ${booking.infantsCount} Infants` : ''}
              </span>
            </div>
          </div>

          {['confirmed', 'ongoing', 'completed'].includes(booking.status) && (
            <button type="button" className="btn-teal" onClick={handleVoucher}>
              <Download size={16} />
              <span>Download voucher</span>
            </button>
          )}
        </div>

        <div className="details-grid">
          <div className="details-main-col">
            {/* Travellers */}
            <section className="details-section-card">
              <h2>Traveller details</h2>
              {booking.travellers?.length ? (
                <ul className="details-list">
                  {booking.travellers.map((t) => (
                    <li key={t.id}>
                      <strong>{t.full_name}</strong> ({t.traveller_type}
                      {t.age ? `, ${t.age} yrs` : ''}) {t.is_lead ? '• Lead Traveller' : ''}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  {booking.adultsCount} Adults, {booking.childrenCount} Children,{' '}
                  {booking.infantsCount} Infants
                </p>
              )}
            </section>

            {/* Stay, Room & Transfers */}
            <section className="details-section-card">
              <h2>Stay, transfers &amp; agency</h2>
              <div className="details-kv-grid">
                <div>
                  <Building2 size={16} />
                  <div>
                    <span>Travel Agency</span>
                    <strong>{booking.agencyName || 'Voyantra Verified Partner'}</strong>
                  </div>
                </div>
                <div>
                  <BedDouble size={16} />
                  <div>
                    <span>Hotel &amp; Room Type</span>
                    <strong>
                      {booking.hotel?.name ? `${booking.hotel.name} — ` : ''}
                      {booking.roomType || 'Verified Boutique Room'}
                    </strong>
                  </div>
                </div>
                <div>
                  <Car size={16} />
                  <div>
                    <span>Transfers</span>
                    <strong>{booking.transfers || 'Included as per package'}</strong>
                  </div>
                </div>
              </div>
            </section>

            {/* Itinerary */}
            <section className="details-section-card">
              <h2>Itinerary</h2>
              {booking.itinerary?.length ? (
                <ol className="details-itinerary-list">
                  {booking.itinerary.map((day, idx) => (
                    <li key={idx}>
                      <strong>
                        Day {day.day || idx + 1}: {day.title}
                      </strong>
                      {day.description && <p>{day.description}</p>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>Full day-by-day itinerary is included in your downloadable PDF voucher.</p>
              )}
            </section>

            {/* Selected Activities */}
            {booking.items?.length > 0 && (
              <section className="details-section-card">
                <h2>Selected activities &amp; add-ons</h2>
                <ul className="details-list">
                  {booking.items.map((item) => (
                    <li key={item.id}>
                      {item.title} (x{item.quantity}) — ₹{Number(item.total_price).toLocaleString('en-IN')}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Cancellation Policy */}
            <section className="details-section-card">
              <h2>
                <ShieldAlert size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Cancellation policy
              </h2>
              <p>
                {booking.cancellationPolicy ||
                  'Free cancellation up to 14 days before departure. 25% fee between 7–13 days; 50% fee within 7 days.'}
              </p>
            </section>
          </div>

          <aside className="details-side-col">
            <section className="details-section-card">
              <h2>
                <CreditCard size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Payment breakdown
              </h2>
              <div className="payment-rows">
                <div>
                  <span>Base Package</span>
                  <strong>₹{Number(booking.baseAmount).toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span>Taxes &amp; Fees</span>
                  <strong>₹{Number(booking.taxesAmount).toLocaleString('en-IN')}</strong>
                </div>
                {booking.discountAmount > 0 && (
                  <div>
                    <span>Discount</span>
                    <strong>-₹{Number(booking.discountAmount).toLocaleString('en-IN')}</strong>
                  </div>
                )}
                <div className="payment-total-row">
                  <span>Total Amount</span>
                  <strong>₹{Number(booking.totalAmount).toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <span>Booking Status</span>
                  <strong style={{ textTransform: 'capitalize' }}>
                    {booking.status.replace('_', ' ')}
                  </strong>
                </div>
                <div>
                  <span>Payment Status</span>
                  <strong style={{ textTransform: 'capitalize' }}>
                    {booking.paymentStatus.replace('_', ' ')}
                  </strong>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default BookingDetails;
