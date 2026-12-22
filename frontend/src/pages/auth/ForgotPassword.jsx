import { useState } from 'react';
import { Mail, ArrowRight, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './ForgotPassword.css';

const ForgotPassword = () => {
  const { setAuthModalView, initiateForgotPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError('Please enter your registered email address.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await initiateForgotPassword(clean);
    } catch (err) {
      setError(err.message || 'Unable to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="voy-forgot-view">
      <div className="voy-auth-header">
        <h2>Forgot password?</h2>
        <p>Enter your registered email address to receive a verification code.</p>
      </div>

      {error && <div className="voy-auth-banner-error">{error}</div>}

      <form className="voy-forgot-form" onSubmit={handleSubmit} noValidate>
        <div className="voy-auth-field">
          <label htmlFor="forgot-email">Email address</label>
          <div className={`voy-auth-input-wrap ${error ? 'has-error' : ''}`}>
            <Mail size={18} />
            <input
              id="forgot-email"
              type="email"
              placeholder="Enter your registered email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
              }}
              autoComplete="email"
            />
          </div>
        </div>

        <button type="submit" className="voy-auth-primary-btn" disabled={submitting}>
          <span>{submitting ? 'Sending OTP...' : 'Send OTP'}</span>
          {!submitting && <ArrowRight size={18} />}
        </button>
      </form>

      <button
        type="button"
        className="voy-back-to-login-btn"
        onClick={() => setAuthModalView('login')}
      >
        <ArrowLeft size={16} />
        <span>Back to login</span>
      </button>
    </div>
  );
};

export default ForgotPassword;
