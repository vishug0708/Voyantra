import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AtSign, Phone, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './CreateAccount.css';

const CompleteGoogleProfile = () => {
  const { googlePendingData, completeGoogleSignup, closeLoginModal } = useAuth();
  const [username, setUsername] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!/^[a-zA-Z0-9_]{4,30}$/.test(username.trim())) {
      setError('Username must be 4–30 characters using letters, numbers, or underscores.');
      return;
    }
    const digits = mobile.replace(/\D/g, '');
    if (countryCode === '+91' && !/^[6-9]\d{9}$/.test(digits)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!termsAccepted) {
      setError('Please accept the Terms and Privacy Policy.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await completeGoogleSignup({
        username: username.trim().toLowerCase(),
        countryCode,
        mobile: digits,
        termsAccepted,
      });
    } catch (err) {
      setError(err.message || 'Unable to complete your profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="voy-google-complete-view">
      <div className="voy-auth-header">
        <h2>Complete your profile</h2>
        <p>
          Signed in as <strong>{googlePendingData?.email}</strong>. Add a username and mobile
          number to finish creating your user account.
        </p>
      </div>

      {error && <div className="voy-auth-banner-error">{error}</div>}

      <form className="voy-register-form" onSubmit={handleSubmit} noValidate>
        <div className="voy-auth-field">
          <label htmlFor="google-username">Username</label>
          <div className="voy-auth-input-wrap">
            <AtSign size={17} />
            <input
              id="google-username"
              type="text"
              placeholder="Choose a username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
        </div>

        <div className="voy-auth-field">
          <label htmlFor="google-mobile">Mobile number</label>
          <div className="voy-mobile-input-wrap">
            <select
              aria-label="Country calling code"
              className="voy-country-select"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
            >
              <option value="+91">🇮🇳 +91</option>
              <option value="+1">🇺🇸 +1</option>
              <option value="+44">🇬🇧 +44</option>
              <option value="+971">🇦🇪 +971</option>
            </select>
            <span className="voy-mobile-divider" aria-hidden="true" />
            <Phone size={17} className="voy-mobile-phone-icon" />
            <input
              id="google-mobile"
              type="tel"
              inputMode="numeric"
              placeholder="10-digit number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
            />
          </div>
        </div>

        <label className="voy-terms-label">
          <input
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
          />
          <span>
            I agree to the{' '}
            <Link to="/terms" onClick={closeLoginModal}>
              Terms
            </Link>{' '}
            and{' '}
            <Link to="/privacy" onClick={closeLoginModal}>
              Privacy Policy
            </Link>
          </span>
        </label>

        <button type="submit" className="voy-auth-primary-btn" disabled={submitting}>
          <span>{submitting ? 'Completing...' : 'Complete account'}</span>
          {!submitting && <ArrowRight size={18} />}
        </button>
      </form>
    </div>
  );
};

export default CompleteGoogleProfile;
