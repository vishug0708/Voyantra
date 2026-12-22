import { useState } from 'react';
import { Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './ResetPassword.css';

const ResetPassword = () => {
  const { completePasswordReset } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (newPassword.length < 15) {
      setError('New password must be at least 15 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await completePasswordReset({ newPassword, confirmPassword });
    } catch (err) {
      setError(err.message || 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="voy-reset-view">
      <div className="voy-auth-header">
        <h2>Reset password</h2>
        <p>Create a strong new password of at least 15 characters.</p>
      </div>

      {error && <div className="voy-auth-banner-error">{error}</div>}

      <form className="voy-reset-form" onSubmit={handleSubmit} noValidate>
        <div className="voy-auth-field">
          <label htmlFor="reset-new-password">New password</label>
          <div className="voy-auth-input-wrap">
            <Lock size={18} />
            <input
              id="reset-new-password"
              type={showNew ? 'text' : 'password'}
              placeholder="Minimum 15 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
            <button
              type="button"
              className="voy-auth-eye-btn"
              onClick={() => setShowNew((p) => !p)}
              aria-label={showNew ? 'Hide password' : 'Show password'}
            >
              {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div className="voy-auth-field">
          <label htmlFor="reset-confirm-password">Confirm new password</label>
          <div className="voy-auth-input-wrap">
            <Lock size={18} />
            <input
              id="reset-confirm-password"
              type={showConfirm ? 'text' : 'password'}
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
            <button
              type="button"
              className="voy-auth-eye-btn"
              onClick={() => setShowConfirm((p) => !p)}
              aria-label={showConfirm ? 'Hide password' : 'Show password'}
            >
              {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <button type="submit" className="voy-auth-primary-btn" disabled={submitting}>
          <span>{submitting ? 'Updating password...' : 'Reset password'}</span>
          {!submitting && <ArrowRight size={18} />}
        </button>
      </form>
    </div>
  );
};

export default ResetPassword;
