import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, X, User, CalendarCheck, Heart, CreditCard, LogOut } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { images } from '../../../assets/voyantraImages.js';
import './Navbar.css';

const NAV_LINKS = [
  { to: '/destinations', label: 'Destinations' },
  { to: '/tour-packages', label: 'Tour Packages' },
  { to: '/hotels', label: 'Hotels' },
  { to: '/local-guides', label: 'Local Guides' },
  { to: '/offers', label: 'Offers' },
];

const Navbar = () => {
  const { isAuthenticated, user, openLoginModal, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isHomepage = location.pathname === '/';

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleLogout = async () => {
    setDropdownOpen(false);
    await logout();
    navigate('/');
  };

  const initials = (user?.firstName || user?.fullName || 'V').charAt(0).toUpperCase();

  return (
    <>
      <header
        className={`voyantra-navbar ${isHomepage ? 'navbar-fixed' : 'navbar-sticky'} ${
          scrolled ? 'navbar-scrolled' : ''
        }`}
      >
        <div className="voyantra-container navbar-inner">
          <Link to="/" className="navbar-brand" aria-label="VOYANTRA Home">
            {!logoImgFailed ? (
              <img
                src={images.logo}
                alt="VOYANTRA compass logo"
                className="navbar-compass-icon"
                width="28"
                height="28"
                onError={() => setLogoImgFailed(true)}
              />
            ) : (
              <svg
                className="navbar-compass-icon"
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <circle cx="14" cy="14" r="12" stroke="#005B59" strokeWidth="1.8" />
                <path
                  d="M18.2 9.8L15.6 15.6L9.8 18.2L12.4 12.4L18.2 9.8Z"
                  stroke="#005B59"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <circle cx="14" cy="14" r="1.4" fill="#005B59" />
              </svg>
            )}
            <span className="navbar-brand-text">VOYANTRA</span>
          </Link>

          <nav className="navbar-links-desktop" aria-label="Primary Navigation">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `navbar-link ${isActive ? 'navbar-link-active' : ''}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="navbar-actions">
            {isAuthenticated && user ? (
              <div className="navbar-profile-wrap" ref={dropdownRef}>
                <button
                  type="button"
                  className="navbar-profile-trigger"
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  aria-expanded={dropdownOpen}
                >
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt={user.firstName} className="navbar-avatar-img" />
                  ) : (
                    <span className="navbar-avatar-fallback">{initials}</span>
                  )}
                  <span className="navbar-user-name">{user.firstName}</span>
                  <ChevronDown size={16} className={dropdownOpen ? 'chevron-rotated' : ''} />
                </button>

                {dropdownOpen && (
                  <div className="navbar-dropdown" role="menu" onClick={() => setDropdownOpen(false)}>
                    <Link to="/profile" className="navbar-dropdown-item" role="menuitem">
                      <User size={16} />
                      <span>My profile</span>
                    </Link>
                    <Link to="/my-bookings" className="navbar-dropdown-item" role="menuitem">
                      <CalendarCheck size={16} />
                      <span>My bookings</span>
                    </Link>
                    <Link to="/wishlist" className="navbar-dropdown-item" role="menuitem">
                      <Heart size={16} />
                      <span>Wishlist</span>
                    </Link>
                    <Link to="/payment-history" className="navbar-dropdown-item" role="menuitem">
                      <CreditCard size={16} />
                      <span>Payment history</span>
                    </Link>
                    <div className="navbar-dropdown-divider" />
                    <button
                      type="button"
                      className="navbar-dropdown-item navbar-logout-btn"
                      onClick={handleLogout}
                      role="menuitem"
                    >
                      <LogOut size={16} />
                      <span>Logout</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="navbar-login-btn"
                onClick={() => openLoginModal('login')}
              >
                Log in
              </button>
            )}

            <button
              type="button"
              className="navbar-hamburger"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="navbar-mobile-drawer">
            <nav className="navbar-mobile-links" aria-label="Mobile Navigation" onClick={() => setMobileOpen(false)}>
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `navbar-mobile-link ${isActive ? 'navbar-mobile-link-active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {isAuthenticated ? (
                <>
                  <Link to="/my-bookings" className="navbar-mobile-link">
                    My bookings
                  </Link>
                  <Link to="/wishlist" className="navbar-mobile-link">
                    Wishlist
                  </Link>
                  <button
                    type="button"
                    className="navbar-mobile-link navbar-mobile-logout"
                    onClick={handleLogout}
                  >
                    Logout
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="navbar-login-btn navbar-mobile-login"
                  onClick={() => openLoginModal('login')}
                >
                  Log in
                </button>
              )}
            </nav>
          </div>
        )}
      </header>
      {isHomepage && <div className="navbar-fixed-spacer" aria-hidden="true" />}
    </>
  );
};

export default Navbar;
