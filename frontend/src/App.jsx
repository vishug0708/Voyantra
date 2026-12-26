import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import Navbar from './pages/components/common/Navbar';
import Footer from './pages/components/common/Footer';
import AuthModal from './pages/components/common/AuthModal';
import ProtectedRoute from './pages/components/common/ProtectedRoute';
import HomePage from './pages/index';
import TripResults from './pages/TripResults';
import PackageDetails from './pages/PackageDetails';
import TravellerDetails from './pages/TravellerDetails';
import Destinations from './pages/Destinations';
import TourPackages from './pages/TourPackages';
import Hotels from './pages/Hotels';
import LocalGuides from './pages/LocalGuides';
import Offers from './pages/Offers';
import MyBookings from './pages/user/bookings/MyBookings';
import BookingDetails from './pages/user/bookings/BookingDetails';
import './App.css';

const InfoPage = ({ title, subtitle }) => (
  <div className="voyantra-container page-section-pad">
    <div className="page-card-surface">
      <h1 style={{ fontSize: '2rem', marginBottom: 10 }}>{title}</h1>
      <p style={{ color: 'var(--muted-text)' }}>{subtitle}</p>
    </div>
  </div>
);

function AppShell() {
  const { pathname } = useLocation();
  const isPackageDetailsRoute = /^\/(package-details|packages)\//.test(pathname);

  return (
    <div className="app-shell">
      {!isPackageDetailsRoute && <Navbar />}
      <main className="app-main">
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
                    <InfoPage
                      title="Super Admin Dashboard"
                      subtitle="Manage platform operations, partners, guides, and system health."
                    />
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
