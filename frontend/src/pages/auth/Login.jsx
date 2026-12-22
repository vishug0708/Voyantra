import { useState } from 'react';
import { UserRound, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import GoogleAuthButton from './GoogleAuthButton';
import './Login.css';

const Login = () => {
  const { setAuthModalView, loginWithPassword } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const next = {};
    if (!identifier.trim()) next.identifier = 'Please enter your email or username.';
    if (!password) next.password = 'Please enter your password.';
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
      await loginWithPassword({
        identifier: identifier.trim(),
        password,
        rememberMe,
      });
    } catch (err) {
      setServerError(err.message || 'Invalid credentials. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="voy-login-view">
      <div className="voy-auth-header">
        <h2>Welcome back</h2>
        <p>Log in to manage your trips.</p>
      </div>

      <div className="voy-auth-tabs" role="tablist" aria-label="Login method">
        <button type="button" role="tab" aria-selected="true" className="voy-auth-tab is-active">
          Email / Username
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="false"
          className="voy-auth-tab"
          onClick={() => setAuthModalView('email-otp')}
        >
          Email OTP
        </button>
      </div>

      {serverError && <div className="voy-auth-banner-error">{serverError}</div>}

      <form className="voy-login-form" onSubmit={handleSubmit} noValidate>
        <div className="voy-auth-field">
          <label htmlFor="login-identifier">Email or username</label>
          <div className={`voy-auth-input-wrap ${errors.identifier ? 'has-error' : ''}`}>
            <UserRound size={18} />
            <input
              id="login-identifier"
              type="text"
              placeholder="Enter email or username"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                if (errors.identifier) setErrors((p) => ({ ...p, identifier: '' }));
              }}
              autoComplete="username"
            />
          </div>
          {errors.identifier && <span className="voy-auth-error">{errors.identifier}</span>}
        </div>

        <div className="voy-auth-field">
          <label htmlFor="login-password">Password</label>
          <div className={`voy-auth-input-wrap ${errors.password ? 'has-error' : ''}`}>
            <Lock size={18} />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((p) => ({ ...p, password: '' }));
              }}
              autoComplete="current-password"
            />
            <button
              type="button"
              className="voy-auth-eye-btn"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && <span className="voy-auth-error">{errors.password}</span>}
        </div>

        <div className="voy-login-options-row">
          <label className="voy-remember-label">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>Remember me</span>
          </label>

          <button
            type="button"
            className="voy-forgot-link"
            onClick={() => setAuthModalView('forgot-password')}
          >
            Forgot password?
          </button>
        </div>

        <button type="submit" className="voy-auth-primary-btn" disabled={submitting}>
          <span>{submitting ? 'Logging in...' : 'Log in'}</span>
          {!submitting && <ArrowRight size={18} />}
        </button>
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

export default Login;
