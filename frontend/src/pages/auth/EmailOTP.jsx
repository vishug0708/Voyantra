import { useState } from 'react';
import { Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import GoogleAuthButton from './GoogleAuthButton';
import './EmailOTP.css';

const EmailOTP = () => {
  const { setAuthModalView, sendLoginOtp, otpContext, setOtpContext } = useAuth();
  const [email, setEmail] = useState(otpContext?.email || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await sendLoginOtp(clean);
    } catch (err) {
      setError(err.message || 'Unable to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="voy-email-otp-view">
      <div className="voy-auth-header">
        <h2>Welcome back</h2>
        <p>Log in to manage your trips.</p>
      </div>

      <div className="voy-auth-tabs" role="tablist" aria-label="Login method">
        <button
          type="button"
          role="tab"
          aria-selected="false"
          className="voy-auth-tab"
          onClick={() => setAuthModalView('login')}
        >
          Email / Username
        </button>
        <button type="button" role="tab" aria-selected="true" className="voy-auth-tab is-active">
          Email OTP
        </button>
      </div>

      {error && <div className="voy-auth-banner-error">{error}</div>}

      <form className="voy-email-otp-form" onSubmit={handleSubmit} noValidate>
        <div className="voy-auth-field">
          <label htmlFor="otp-email-input">Email address</label>
          <div className={`voy-auth-input-wrap ${error ? 'has-error' : ''}`}>
            <Mail size={18} />
            <input
              id="otp-email-input"
              type="email"
              placeholder="Enter your registered email address"
              value={email}
              onChange={(e) => {
                const nextVal = e.target.value;
                setEmail(nextVal);
                if (otpContext && otpContext.email !== nextVal.trim().toLowerCase()) {
                  setOtpContext(null);
                }
                if (error) setError('');
              }}
              autoComplete="email"
            />
          </div>
          <span className="voy-otp-helper-text">
            We&apos;ll send a 6-digit verification code to your email.
          </span>
        </div>

        <button type="submit" className="voy-auth-primary-btn" disabled={submitting}>
          <span>{submitting ? 'Sending OTP...' : 'Send OTP'}</span>
          {!submitting && <ArrowRight size={18} />}
        </button>

        <p className="voy-otp-traveller-note">Email OTP is available for registered users only.</p>
      </form>

      <div className="voy-auth-divider">
        <span>or</span>
      </div>

      <GoogleAuthButton />

      <div className="voy-auth-switch">
        New to Voyantra?{' '}
        <button type="button" onClick={() => setAuthModalView('create-account')}>
          Create account
        </button>
      </div>
    </div>
  );
};

export default EmailOTP;
