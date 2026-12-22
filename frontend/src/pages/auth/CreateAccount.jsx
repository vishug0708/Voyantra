import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserRound, AtSign, Mail, Phone, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import GoogleAuthButton from './GoogleAuthButton';
import './CreateAccount.css';

const COUNTRY_CODES = [
  { code: '+91', flag: '🇮🇳', label: 'India (+91)' },
  { code: '+1', flag: '🇺🇸', label: 'USA (+1)' },
  { code: '+44', flag: '🇬🇧', label: 'UK (+44)' },
  { code: '+971', flag: '🇦🇪', label: 'UAE (+971)' },
  { code: '+65', flag: '🇸🇬', label: 'Singapore (+65)' },
];

const getPasswordStrength = (pw) => {
  if (!pw) return { label: '', level: 0 };
  if (pw.length < 15) return { label: `Use at least 15 characters (${pw.length}/15)`, level: 1 };
  const hasMix = /[a-z]/.test(pw) && /[A-Z0-9!@#$%^&*]/.test(pw);
  if (pw.length >= 20 && hasMix) return { label: 'Strong passphrase', level: 3 };
  return { label: 'Good passphrase', level: 2 };
};

const CreateAccount = () => {
  const { setAuthModalView, closeLoginModal, initiateRegistration } = useAuth();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const validate = () => {
    const next = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name.';
    }
    if (!/^[a-zA-Z0-9_]{4,30}$/.test(username.trim())) {
      next.username = '4–30 characters (letters, numbers, underscores).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    const digits = mobile.replace(/\D/g, '');
    if (countryCode === '+91' && !/^[6-9]\d{9}$/.test(digits)) {
      next.mobile = 'Enter a valid 10-digit Indian mobile number.';
    } else if (digits.length < 7 || digits.length > 15) {
      next.mobile = 'Enter a valid mobile number.';
    }
    if (password.length < 15) {
      next.password = 'Password must be at least 15 characters.';
    }
    if (password !== confirmPassword) {
      next.confirmPassword = 'Passwords do not match.';
    }
    if (!termsAccepted) {
      next.terms = 'Please accept the Terms and Privacy Policy.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setServerError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      await initiateRegistration({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        countryCode,
        mobile: mobile.replace(/\D/g, ''),
        password,
        confirmPassword,
        termsAccepted,
      });
    } catch (err) {
      setServerError(err.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="voy-register-view">
      <div className="voy-auth-header">
        <h2>Create account</h2>
        <svg
          className="voy-auth-gold-underline"
          width="94"
          height="8"
          viewBox="0 0 94 8"
          fill="none"
          aria-hidden="true"
        >
          <path d="M2 5.5C28 1.5 66 1.5 92 5.5" stroke="#D58A12" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <p>
          Join VOYANTRA to connect with local guides, plan trips and explore authentic experiences.
        </p>
      </div>

      {serverError && <div className="voy-auth-banner-error">{serverError}</div>}

      <form className="voy-register-form" onSubmit={handleSubmit} noValidate>
        <div className="voy-register-row-two">
          <div className="voy-auth-field">
            <label htmlFor="reg-fullname">Full name</label>
            <div className={`voy-auth-input-wrap ${errors.fullName ? 'has-error' : ''}`}>
              <UserRound size={17} />
              <input
                id="reg-fullname"
                type="text"
                placeholder="Enter your full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
              />
            </div>
            {errors.fullName && <span className="voy-auth-error">{errors.fullName}</span>}
          </div>

          <div className="voy-auth-field">
            <label htmlFor="reg-username">Username</label>
            <div className={`voy-auth-input-wrap ${errors.username ? 'has-error' : ''}`}>
              <AtSign size={17} />
              <input
                id="reg-username"
                type="text"
                placeholder="Choose a username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
            </div>
            {errors.username && <span className="voy-auth-error">{errors.username}</span>}
          </div>
        </div>

        <div className="voy-auth-field">
          <label htmlFor="reg-email">Email address</label>
          <div className={`voy-auth-input-wrap ${errors.email ? 'has-error' : ''}`}>
            <Mail size={17} />
            <input
              id="reg-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          {errors.email && <span className="voy-auth-error">{errors.email}</span>}
        </div>

        <div className="voy-auth-field">
          <label htmlFor="reg-mobile">Mobile number</label>
          <div className={`voy-mobile-input-wrap ${errors.mobile ? 'has-error' : ''}`}>
            <select
              aria-label="Country calling code"
              className="voy-country-select"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code}
                </option>
              ))}
            </select>
            <span className="voy-mobile-divider" aria-hidden="true" />
            <Phone size={17} className="voy-mobile-phone-icon" />
            <input
              id="reg-mobile"
              type="tel"
              inputMode="numeric"
              placeholder="10-digit number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              autoComplete="tel"
            />
          </div>
          {errors.mobile && <span className="voy-auth-error">{errors.mobile}</span>}
        </div>

        <div className="voy-register-row-two">
          <div className="voy-auth-field">
            <label htmlFor="reg-password">Password</label>
            <div className={`voy-auth-input-wrap ${errors.password ? 'has-error' : ''}`}>
              <Lock size={17} />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Create a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                className="voy-auth-eye-btn"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {strength.label && (
              <span className={`voy-pw-strength level-${strength.level}`}>{strength.label}</span>
            )}
            {errors.password && <span className="voy-auth-error">{errors.password}</span>}
          </div>

          <div className="voy-auth-field">
            <label htmlFor="reg-confirm-password">Confirm password</label>
            <div className={`voy-auth-input-wrap ${errors.confirmPassword ? 'has-error' : ''}`}>
              <Lock size={17} />
              <input
                id="reg-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                className="voy-auth-eye-btn"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.confirmPassword && (
              <span className="voy-auth-error">{errors.confirmPassword}</span>
            )}
          </div>
        </div>

        <div className="voy-terms-row">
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
          {errors.terms && <span className="voy-auth-error">{errors.terms}</span>}
        </div>

        <button type="submit" className="voy-auth-primary-btn" disabled={submitting}>
          <span>{submitting ? 'Creating account...' : 'Create account'}</span>
          {!submitting && <ArrowRight size={18} />}
        </button>
      </form>

      <div className="voy-auth-divider">
        <span>or</span>
      </div>

      <GoogleAuthButton />

      <div className="voy-auth-switch">
        Already have an account?{' '}
        <button type="button" onClick={() => setAuthModalView('login')}>
          Log in
        </button>
      </div>
    </div>
  );
};

export default CreateAccount;
