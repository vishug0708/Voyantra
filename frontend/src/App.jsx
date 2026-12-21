import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import Navbar from './pages/components/common/Navbar';
import Footer from './pages/components/common/Footer';
import LoginModal from './pages/components/common/LoginModal';
import ProtectedRoute from './pages/components/common/ProtectedRoute';
import HomePage from './pages/index';
import TripResults from './pages/TripResults';
import MyBookings from './pages/traveller/bookings/MyBookings';
import BookingDetails from './pages/traveller/bookings/BookingDetails';
import './App.css';

const InfoPage = ({ title, subtitle }) => (
  <div className="voyantra-container page-section-pad">
    <div className="page-card-surface">
      <h1 style={{ fontSize: '2rem', marginBottom: 10 }}>{title}</h1>
      <p style={{ color: 'var(--muted-text)' }}>{subtitle}</p>
    </div>
  </div>
);

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="app-shell">
          <Navbar />
          <main className="app-main">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/trip-results" element={<TripResults pageTitle="Trip search results" />} />
              <Route path="/tour-packages" element={<TripResults pageTitle="Tour Packages" />} />
              <Route path="/tour-packages/:slug" element={<TripResults pageTitle="Package Details" />} />
              <Route path="/destinations" element={<TripResults pageTitle="Explore Destinations" />} />
              <Route path="/destinations/:slug" element={<TripResults pageTitle="Destination Escapes" />} />
              <Route
                path="/hotels"
                element={
                  <InfoPage
                    title="Verified Hotels"
                    subtitle="Handpicked boutique resorts, heritage havelis, and luxury stays across India and beyond."
                  />
                }
              />
              <Route
                path="/local-guides"
                element={
                  <InfoPage
                    title="Local Guides"
                    subtitle="Connect with verified regional storytellers, mountain leaders, and cultural experts."
                  />
                }
              />
              <Route
                path="/offers"
                element={
                  <InfoPage
                    title="Active Travel Offers"
                    subtitle="Use code VOYANTRA10 to save 10% (up to ₹5,000) on eligible verified escapes."
                  />
                }
              />
              <Route
                path="/my-bookings"
                element={
                  <ProtectedRoute allowedRoles={['traveller', 'admin']}>
                    <MyBookings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-bookings/:bookingId"
                element={
                  <ProtectedRoute allowedRoles={['traveller', 'admin']}>
                    <BookingDetails />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={['traveller', 'hotel_partner', 'travel_agency', 'local_guide', 'admin']}>
                    <InfoPage title="My Profile" subtitle="Manage your Voyantra traveller profile and preferences." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/wishlist"
                element={
                  <ProtectedRoute allowedRoles={['traveller', 'admin']}>
                    <InfoPage title="Saved Wishlist" subtitle="Your saved escapes and favourite destinations." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/payment-history"
                element={
                  <ProtectedRoute allowedRoles={['traveller', 'admin']}>
                    <InfoPage title="Payment History" subtitle="View your Razorpay receipts, invoices, and refund status." />
                  </ProtectedRoute>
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
          <Footer />
          <LoginModal />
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
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
