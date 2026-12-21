import { useState } from 'react';
import { Link } from 'react-router-dom';
import { images } from '../../../assets/voyantraImages.js';
import './Footer.css';

const Footer = () => {
  const currentYear = new Date().getFullYear();
  const [logoImgFailed, setLogoImgFailed] = useState(false);

  return (
    <footer className="voyantra-footer">
      <div className="voyantra-container footer-grid">
        <div className="footer-brand-col">
          <Link to="/" className="footer-brand-logo" aria-label="VOYANTRA Home">
            {!logoImgFailed ? (
              <img
                src={images.logo}
                alt="VOYANTRA compass logo"
                width="28"
                height="28"
                style={{ objectFit: 'contain' }}
                onError={() => setLogoImgFailed(true)}
              />
            ) : (
              <svg
                width="28"
                height="28"
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <circle cx="14" cy="14" r="12" stroke="#FFFFFF" strokeWidth="1.8" />
                <path
                  d="M18.2 9.8L15.6 15.6L9.8 18.2L12.4 12.4L18.2 9.8Z"
                  stroke="#FFFFFF"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <circle cx="14" cy="14" r="1.4" fill="#FFFFFF" />
              </svg>
            )}
            <span>VOYANTRA</span>
          </Link>

          <p className="footer-tagline">
            Indian travel and beyond, curated for real experiences.
          </p>

          <div className="footer-socials" aria-label="Social Media">
            <a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="20" height="20" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
              </svg>
            </a>
            <a href="https://youtube.com" target="_blank" rel="noreferrer" aria-label="YouTube">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="5" width="20" height="14" rx="4" />
                <polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none" />
              </svg>
            </a>
            <a href="https://facebook.com" target="_blank" rel="noreferrer" aria-label="Facebook">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
              </svg>
            </a>
            <a href="https://linkedin.com" target="_blank" rel="noreferrer" aria-label="LinkedIn">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
                <rect x="2" y="9" width="4" height="12" />
                <circle cx="4" cy="4" r="2" />
              </svg>
            </a>
          </div>
        </div>

        <div className="footer-col">
          <h3>Explore</h3>
          <ul>
            <li><Link to="/destinations">Destinations</Link></li>
            <li><Link to="/tour-packages">Tour Packages</Link></li>
            <li><Link to="/hotels">Hotels</Link></li>
            <li><Link to="/local-guides">Local Guides</Link></li>
            <li><Link to="/offers">Offers</Link></li>
          </ul>
        </div>

        <div className="footer-col">
          <h3>Company</h3>
          <ul>
            <li><Link to="/about">About Us</Link></li>
            <li><Link to="/why-voyantra">Why Voyantra</Link></li>
            <li><Link to="/careers">Careers</Link></li>
            <li><Link to="/press">Press</Link></li>
          </ul>
        </div>

        <div className="footer-col">
          <h3>Support</h3>
          <ul>
            <li><Link to="/help">Help Centre</Link></li>
            <li><Link to="/my-bookings">Manage Booking</Link></li>
            <li><Link to="/cancellation-policy">Cancellation Policy</Link></li>
            <li><Link to="/contact">Contact Us</Link></li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="voyantra-container footer-bottom-inner">
          <p>© {currentYear} VOYANTRA. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
