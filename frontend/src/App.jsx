import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import toast, { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import Navbar from './pages/components/common/Navbar';
import Footer from './pages/components/common/Footer';
import AuthModal from './pages/components/common/AuthModal';
import ProtectedRoute from './pages/components/common/ProtectedRoute';
import HomePage from './pages/index';
import {
  fetchAdminBookings,
  assignBookingGuide,
  cancelAdminBooking,
} from './services/packageService';
import { formatINR } from './utils/packageDetails/pricingCalculator';
import './App.css';

const TripResults = lazy(() => import('./pages/TripResults'));
const PackageDetails = lazy(() => import('./pages/PackageDetails'));
const TravellerDetails = lazy(() => import('./pages/TravellerDetails'));
const Destinations = lazy(() => import('./pages/Destinations'));
const TourPackages = lazy(() => import('./pages/TourPackages'));
const Hotels = lazy(() => import('./pages/Hotels'));
const LocalGuides = lazy(() => import('./pages/LocalGuides'));
const Offers = lazy(() => import('./pages/Offers'));
const MyBookings = lazy(() => import('./pages/user/bookings/MyBookings'));
const BookingDetails = lazy(() => import('./pages/user/bookings/BookingDetails'));

const InfoPage = ({ title, subtitle }) => (
  <div className="voyantra-container page-section-pad">
    <div className="page-card-surface">
      <h1 style={{ fontSize: '2rem', marginBottom: 10 }}>{title}</h1>
      <p style={{ color: 'var(--muted-text)' }}>{subtitle}</p>
    </div>
  </div>
);

const SuperAdminDashboard = () => {
  const [bookings, setBookings] = useState([]);
  const [stats, setStats] = useState({ totalBookings: 0, confirmedBookings: 0, totalRevenue: 0, pendingGuideAssignments: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [guideModalBooking, setGuideModalBooking] = useState(null);
  const [guideForm, setGuideForm] = useState({
    guideName: '',
    guidePhone: '',
    pickupLocation: '',
    pickupTime: '09:00 AM',
    vehicleInfo: '',
    specialInstructions: '',
  });
  const [submittingGuide, setSubmittingGuide] = useState(false);

  const loadBookings = useCallback(async () => {
    try {
      const data = await fetchAdminBookings({
        status: statusFilter === 'ALL' ? '' : statusFilter,
        search: searchQuery.trim(),
      });
      setBookings(data?.bookings || []);
      setStats(data?.stats || { totalBookings: 0, confirmedBookings: 0, totalRevenue: 0, pendingGuideAssignments: 0 });
    } catch (err) {
      toast.error(err?.message || 'Unable to load admin bookings.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    let active = true;
    fetchAdminBookings({
      status: statusFilter === 'ALL' ? '' : statusFilter,
      search: searchQuery.trim(),
    })
      .then((data) => {
        if (!active) return;
        setBookings(data?.bookings || []);
        setStats(data?.stats || { totalBookings: 0, confirmedBookings: 0, totalRevenue: 0, pendingGuideAssignments: 0 });
      })
      .catch((err) => {
        if (active) toast.error(err?.message || 'Unable to load admin bookings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, searchQuery]);

  const openGuideModal = (b) => {
    setGuideModalBooking(b);
    setGuideForm({
      guideName: b.guideAssignment?.guideName || '',
      guidePhone: b.guideAssignment?.guidePhone || '',
      pickupLocation: b.guideAssignment?.pickupLocation || '',
      pickupTime: b.guideAssignment?.pickupTime || '09:00 AM',
      vehicleInfo: b.guideAssignment?.vehicleInfo || '',
      specialInstructions: b.guideAssignment?.specialInstructions || '',
    });
  };

  const handleAssignGuide = async (e) => {
    e.preventDefault();
    if (!guideModalBooking) return;
    setSubmittingGuide(true);
    try {
      const res = await assignBookingGuide(guideModalBooking.bookingCode, guideForm);
      toast.success(
        res?.notificationSentImmediately
          ? 'Guide assigned and traveller notified immediately.'
          : 'Guide assigned. Email scheduled for 2 days before departure.'
      );
      setGuideModalBooking(null);
      loadBookings();
    } catch (err) {
      toast.error(err?.message || 'Unable to assign local guide.');
    } finally {
      setSubmittingGuide(false);
    }
  };

  const handleAdminCancel = async (b) => {
    const reason = window.prompt(`Cancel booking ${b.bookingCode}? Enter reason:`);
    if (reason === null) return;
    try {
      await cancelAdminBooking(b.bookingCode, reason || 'Cancelled by administrator');
      toast.success(`Booking ${b.bookingCode} cancelled.`);
      loadBookings();
    } catch (err) {
      toast.error(err?.message || 'Unable to cancel booking.');
    }
  };

  return (
    <div className="voyantra-container page-section-pad">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', marginBottom: 4 }}>
            Super Admin · Bookings &amp; Local Guides
          </h1>
          <p style={{ color: 'var(--muted-text)' }}>
            Monitor 100% paid bookings, manage cancellations, and manually assign verified local guides.
          </p>
        </div>
        <button type="button" className="btn-outline-teal" onClick={loadBookings}>
          Refresh
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 20 }}>
        <div className="page-card-surface" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--muted-text)' }}>Total Bookings</div>
          <strong style={{ fontSize: '1.5rem', color: '#00484b' }}>{stats.totalBookings}</strong>
        </div>
        <div className="page-card-surface" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--muted-text)' }}>Confirmed / Ongoing</div>
          <strong style={{ fontSize: '1.5rem', color: '#00484b' }}>{stats.confirmedBookings}</strong>
        </div>
        <div className="page-card-surface" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--muted-text)' }}>Full Revenue Collected</div>
          <strong style={{ fontSize: '1.5rem', color: '#00484b' }}>{formatINR(stats.totalRevenue)}</strong>
        </div>
        <div className="page-card-surface" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--muted-text)' }}>Pending Guide Assignment</div>
          <strong style={{ fontSize: '1.5rem', color: '#d69a18' }}>{stats.pendingGuideAssignments}</strong>
        </div>
      </div>

      <div className="page-card-surface" style={{ marginBottom: 20, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="search"
          placeholder="Search booking code, package, or email..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{ flex: '1 1 240px', padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
        >
          <option value="ALL">All Statuses</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="ONGOING">Ongoing</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="page-card-surface">Loading bookings...</div>
      ) : bookings.length === 0 ? (
        <div className="page-card-surface">No bookings match your filter.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {bookings.map((b) => (
            <div key={b.id || b.bookingCode} className="page-card-surface" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                  <strong>{b.bookingCode}</strong>
                  <span style={{ fontSize: '0.78rem', padding: '2px 8px', borderRadius: 999, background: '#eaf7f4', color: '#00484b', fontWeight: 700 }}>
                    {b.status}
                  </span>
                  <span style={{ fontSize: '0.78rem', padding: '2px 8px', borderRadius: 999, background: '#f5f4ef', color: '#333' }}>
                    Payment: {b.paymentStatus}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{b.packageTitle}</div>
                <div style={{ fontSize: '0.86rem', color: 'var(--muted-text)' }}>
                  {b.destination} · {b.startDate ? new Date(b.startDate).toLocaleDateString('en-IN') : ''} · {b.adults} Adults, {b.children} Children · {formatINR(b.totalAmount)}
                </div>
                <div style={{ fontSize: '0.84rem', marginTop: 6 }}>
                  {b.guideAssignment?.assigned ? (
                    <span style={{ color: '#16845b', fontWeight: 600 }}>
                      Guide: {b.guideAssignment.guideName} ({b.guideAssignment.guidePhone}) ·{' '}
                      {b.guideAssignment.notifiedAt ? 'Traveller notified' : 'Scheduled 2 days prior'}
                    </span>
                  ) : (
                    <span style={{ color: '#b45309' }}>No local guide assigned yet</span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {['CONFIRMED', 'ONGOING', 'confirmed', 'ongoing'].includes(b.status) && (
                  <>
                    <button type="button" className="btn-teal" onClick={() => openGuideModal(b)}>
                      {b.guideAssignment?.assigned ? 'Update Guide' : 'Assign Guide'}
                    </button>
                    <button type="button" className="btn-outline-teal" onClick={() => handleAdminCancel(b)}>
                      Cancel &amp; Refund
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {guideModalBooking && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1500,
            background: 'rgba(0,28,30,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <form
            onSubmit={handleAssignGuide}
            className="page-card-surface"
            style={{ width: '100%', maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem' }}>
              Assign Local Guide · {guideModalBooking.bookingCode}
            </h2>
            <input
              required
              placeholder="Guide Full Name *"
              value={guideForm.guideName}
              onChange={(e) => setGuideForm((p) => ({ ...p, guideName: e.target.value }))}
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
            />
            <input
              required
              placeholder="Guide Contact Phone *"
              value={guideForm.guidePhone}
              onChange={(e) => setGuideForm((p) => ({ ...p, guidePhone: e.target.value }))}
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
            />
            <input
              required
              placeholder="Pickup Location *"
              value={guideForm.pickupLocation}
              onChange={(e) => setGuideForm((p) => ({ ...p, pickupLocation: e.target.value }))}
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
            />
            <input
              placeholder="Pickup Time (e.g., 09:00 AM)"
              value={guideForm.pickupTime}
              onChange={(e) => setGuideForm((p) => ({ ...p, pickupTime: e.target.value }))}
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
            />
            <input
              placeholder="Vehicle Details (e.g., Innova Crysta · GA-03-T-1122)"
              value={guideForm.vehicleInfo}
              onChange={(e) => setGuideForm((p) => ({ ...p, vehicleInfo: e.target.value }))}
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
            />
            <textarea
              rows={2}
              placeholder="Special Instructions"
              value={guideForm.specialInstructions}
              onChange={(e) => setGuideForm((p) => ({ ...p, specialInstructions: e.target.value }))}
              style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid #d9dddc' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
              <button type="button" className="btn-outline-teal" onClick={() => setGuideModalBooking(null)}>
                Close
              </button>
              <button type="submit" className="btn-teal" disabled={submittingGuide}>
                {submittingGuide ? 'Assigning...' : 'Save Guide Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

function AppShell() {
  const { pathname } = useLocation();
  const isPackageDetailsRoute = /^\/(package-details|packages|booking)\//.test(pathname);

  return (
    <div className="app-shell">
      {!isPackageDetailsRoute && <Navbar />}
      <main className="app-main">
        <Suspense
          fallback={
            <div style={{ padding: '64px 24px', textAlign: 'center', color: '#00484b', fontWeight: 600 }}>
              Loading Voyantra...
            </div>
          }
        >
          <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/trip-results" element={<TripResults pageTitle="Trip search results" />} />
              <Route path="/package-details/:packageId" element={<PackageDetails />} />
              <Route path="/packages/:packageId" element={<PackageDetails />} />
              <Route
                path="/booking/traveller-details"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <TravellerDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/booking/documents"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <TravellerDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/booking/review"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <TravellerDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/booking/payment"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <TravellerDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/booking/confirmation"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <TravellerDetails />
                  </ProtectedRoute>
                }
              />
              <Route path="/tour-packages" element={<TourPackages />} />
              <Route path="/tour-packages/:slug" element={<TourPackages />} />
              <Route path="/destinations" element={<Destinations />} />
              <Route path="/destinations/:slug" element={<Destinations />} />
              <Route path="/hotels" element={<Hotels />} />
              <Route path="/local-guides" element={<LocalGuides />} />
              <Route path="/offers" element={<Offers />} />
              <Route
                path="/my-bookings"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <MyBookings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-bookings/:bookingId"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <BookingDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/super-admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['super_admin']}>
                    <SuperAdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hotel-partner/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['hotel_partner']}>
                    <InfoPage
                      title="Hotel Partner Dashboard"
                      subtitle="Manage your verified properties, room inventory, and reservations."
                    />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/guide/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['guide']}>
                    <InfoPage
                      title="Local Guide Dashboard"
                      subtitle="Manage your guided tours, availability, and traveller requests."
                    />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/travel-agency/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['travel_agency']}>
                    <InfoPage
                      title="Travel Agency Dashboard"
                      subtitle="Manage your curated tour packages, departures, and bookings."
                    />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute
                    allowedRoles={['user', 'hotel_partner', 'travel_agency', 'guide', 'super_admin']}
                  >
                    <InfoPage title="My Profile" subtitle="Manage your Voyantra profile and preferences." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wishlist"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <InfoPage title="Saved Wishlist" subtitle="Your saved escapes and favourite destinations." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/payment-history"
                element={
                  <ProtectedRoute allowedRoles={['user', 'super_admin']}>
                    <InfoPage title="Payment History" subtitle="View your Razorpay receipts, invoices, and refund status." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/terms"
                element={
                  <InfoPage
                    title="Terms of Service"
                    subtitle="Review Voyantra's booking terms, traveller guidelines, and partner policies."
                  />
                }
              />
              <Route
                path="/privacy"
                element={
                  <InfoPage
                    title="Privacy Policy"
                    subtitle="Learn how Voyantra protects your personal data, sessions, and travel records."
                  />
                }
              />
              <Route
                path="/contact"
                element={
                  <InfoPage
                    title="Contact Support"
                    subtitle="Reach our Voyantra travel desk at support@voyantra.in for booking assistance."
                  />
                }
              />
              <Route
                path="*"
                element={
                  <InfoPage
                    title="Page not found"
                    subtitle="The page you requested could not be found."
                  />
                }
              />
          </Routes>
        </Suspense>
      </main>
          {!isPackageDetailsRoute && <Footer />}
          <AuthModal />
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: '#FFFFFF',
                color: '#191713',
                border: '1px solid #E5E2DC',
                fontFamily: 'DM Sans, sans-serif',
              },
            }}
          />
        </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
