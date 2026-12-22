import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import Login from '../../auth/Login';
import EmailOTP from '../../auth/EmailOTP';
import VerifyOTP from '../../auth/VerifyOTP';
import CreateAccount from '../../auth/CreateAccount';
import ForgotPassword from '../../auth/ForgotPassword';
import ResetPassword from '../../auth/ResetPassword';
import CompleteGoogleProfile from '../../auth/CompleteGoogleProfile';
import './AuthModal.css';

const WIDTH_BY_VIEW = {
  login: 'voy-auth-modal--sm',
  'forgot-password': 'voy-auth-modal--sm',
  'reset-password': 'voy-auth-modal--sm',
  'complete-google-profile': 'voy-auth-modal--sm',
  'email-otp': 'voy-auth-modal--md',
  'verify-otp': 'voy-auth-modal--md',
  'create-account': 'voy-auth-modal--lg',
};

const AuthModal = () => {
  const { authModalOpen, authModalView, closeLoginModal } = useAuth();
  const modalRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!authModalOpen) return undefined;

    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusFirst = () => {
      const container = modalRef.current;
      if (!container) return;
      const focusable = container.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length) {
        focusable[0].focus();
      }
    };

    const timer = setTimeout(focusFirst, 20);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeLoginModal();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll(
            'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [authModalOpen, closeLoginModal]);

  if (!authModalOpen) return null;

  const widthClass = WIDTH_BY_VIEW[authModalView] || 'voy-auth-modal--sm';

  const renderView = () => {
    switch (authModalView) {
      case 'email-otp':
        return <EmailOTP />;
      case 'verify-otp':
        return <VerifyOTP />;
      case 'create-account':
        return <CreateAccount />;
      case 'forgot-password':
        return <ForgotPassword />;
      case 'reset-password':
        return <ResetPassword />;
      case 'complete-google-profile':
        return <CompleteGoogleProfile />;
      case 'login':
      default:
        return <Login />;
    }
  };

  return (
    <div
      className="voy-auth-backdrop"
      onClick={closeLoginModal}
      role="dialog"
      aria-modal="true"
      aria-label="Voyantra Authentication"
    >
      <div
        ref={modalRef}
        className={`voy-auth-modal ${widthClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="voy-auth-close"
          onClick={closeLoginModal}
          aria-label="Close authentication modal"
        >
          <X size={20} />
        </button>

        <div className="voy-auth-brand">
          <img src="/voyantra-compass.svg" alt="" className="voy-auth-logo" />
          <span>VOYANTRA</span>
        </div>

        {renderView()}
      </div>
    </div>
  );
};

export default AuthModal;
