import { useState } from 'react';
import { X, Mail, Lock, User, Compass } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../../context/AuthContext';
import './LoginModal.css';

const ROLES = [
  { value: 'traveller', label: 'Traveller' },
  { value: 'hotel_partner', label: 'Hotel Partner' },
  { value: 'travel_agency', label: 'Travel Agency' },
  { value: 'local_guide', label: 'Local Guide' },
  { value: 'admin', label: 'Admin' },
];

const LoginModal = () => {
  const {
    authModalOpen,
    authModalMode,
    setAuthModalMode,
    closeLoginModal,
    login,
    register,
  } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('traveller');
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const isRegister = authModalMode === 'register';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (isRegister) {
        await register({ fullName, email, password, role });
      } else {
        await login({ email, password });
      }
    } catch (err) {
      toast.error(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-modal-backdrop" onClick={closeLoginModal} role="dialog" aria-modal="true">
      <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="auth-modal-close"
          onClick={closeLoginModal}
          aria-label="Close login modal"
        >
          <X size={20} />
        </button>

        <div className="auth-modal-header">
          <div className="auth-modal-brand">
            <Compass size={22} />
            <span>VOYANTRA</span>
          </div>
          <h2>{isRegister ? 'Create your account' : 'Welcome back'}</h2>
          <p>
            {isRegister
              ? 'Join Voyantra to plan, book, and manage your journeys.'
              : 'Sign in to access your bookings, wishlist, and personalised escapes.'}
          </p>
        </div>

        <form className="auth-modal-form" onSubmit={handleSubmit}>
          <div className="auth-role-row">
            <label htmlFor="auth-role-select">Portal Role</label>
            <select
              id="auth-role-select"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              {ROLES.filter((r) => !isRegister || r.value !== 'admin').map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {isRegister && (
            <div className="auth-input-group">
              <User size={17} />
              <input
                type="text"
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="auth-input-group">
            <Mail size={17} />
            <input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="auth-input-group">
            <Lock size={17} />
            <input
              type="password"
              placeholder="Password (min 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>

          <button type="submit" className="btn-teal auth-submit-btn" disabled={submitting}>
            {submitting
              ? 'Please wait...'
              : isRegister
                ? 'Create account'
                : 'Log in'}
          </button>
        </form>

        <div className="auth-modal-footer">
          {isRegister ? (
            <p>
              Already have an account?{' '}
              <button type="button" onClick={() => setAuthModalMode('login')}>
                Log in
              </button>
            </p>
          ) : (
            <p>
              New to Voyantra?{' '}
              <button type="button" onClick={() => setAuthModalMode('register')}>
                Create an account
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default LoginModal;
