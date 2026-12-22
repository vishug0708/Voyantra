import { useEffect, useRef, useState } from 'react';
import { Mail, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import GoogleAuthButton from './GoogleAuthButton';
import './VerifyOTP.css';

const VerifyOTP = () => {
  const {
    otpContext,
    setOtpContext,
    setAuthModalView,
    verifyOtpChallenge,
    resendOtpChallenge,
  } = useAuth();

  const purpose = otpContext?.purpose || 'login';
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [secondsLeft, setSecondsLeft] = useState(otpContext?.resendSeconds || 60);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  const inputRefs = useRef([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const formatCountdown = (sec) => {
    const mins = String(Math.floor(sec / 60)).padStart(2, '0');
    const secs = String(sec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const handleDigitChange = (index, value) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const sliced = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      sliced.forEach((char, i) => {
        next[i] = char;
      });
      setDigits(next);
      const focusIdx = Math.min(sliced.length, 5);
      inputRefs.current[focusIdx]?.focus();
      setError('');
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = clean;
      return next;
    });
    setError('');
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((char, idx) => {
      next[idx] = char;
    });
    setDigits(next);
    setError('');
    const focusIdx = Math.min(pasted.length, 5);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleEditEmail = () => {
    setOtpContext((prev) => ({
      ...prev,
      challengeId: null,
    }));
    if (purpose === 'registration') {
      setAuthModalView('create-account');
    } else if (purpose === 'forgot_password') {
      setAuthModalView('forgot-password');
    } else {
      setAuthModalView('email-otp');
    }
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || resending) return;
    setResending(true);
    setError('');
    try {
      const res = await resendOtpChallenge();
      setDigits(['', '', '', '', '', '']);
      setSecondsLeft(res?.resendSeconds || 60);
      inputRefs.current[0]?.focus();
      toast.success('A new verification code has been sent to your email.');
    } catch (err) {
      setError(err.message || 'Unable to resend OTP right now.');
    } finally {
      setResending(false);
    }
  };

  const otpValue = digits.join('');
  const isComplete = otpValue.length === 6;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isComplete || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await verifyOtpChallenge(otpValue);
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    purpose === 'registration'
      ? 'Verify your email'
      : purpose === 'forgot_password'
        ? 'Verify your email'
        : 'Welcome back';

  const subtitle =
    purpose === 'registration'
      ? "We've sent a verification code to your email."
      : purpose === 'forgot_password'
        ? "We've sent a verification code to reset your password."
        : 'Log in to manage your trips.';

  const ctaLabel =
    purpose === 'registration'
      ? 'Verify & create account'
      : purpose === 'forgot_password'
        ? 'Verify OTP'
        : 'Verify & log in';

  return (
    <div className="voy-verify-otp-view">
      <div className="voy-auth-header">
        <h2>{heading}</h2>
        <p>{subtitle}</p>
      </div>

      {purpose === 'login' && (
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
      )}

      {error && <div className="voy-auth-banner-error">{error}</div>}

      <form className="voy-verify-otp-form" onSubmit={handleSubmit}>
        <div className="voy-auth-field">
          <label>Email address</label>
          <div className="voy-masked-email-box">
            <div className="voy-masked-email-left">
              <Mail size={18} />
              <span>{otpContext?.maskedEmail || otpContext?.email}</span>
            </div>
            <button type="button" className="voy-edit-email-btn" onClick={handleEditEmail}>
              Edit
            </button>
          </div>
        </div>

        <div className="voy-auth-field">
          <label>Enter 6-digit OTP</label>
          <div className="voy-otp-boxes" onPaste={handlePaste}>
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                className={`voy-otp-box ${digit ? 'has-value' : ''}`}
                aria-label={`OTP digit ${idx + 1}`}
              />
            ))}
          </div>
        </div>

        <div className="voy-otp-status-row">
          <span>Code sent to {otpContext?.maskedEmail || otpContext?.email}</span>
          {secondsLeft > 0 ? (
            <span className="voy-otp-countdown">Resend OTP in {formatCountdown(secondsLeft)}</span>
          ) : (
            <button
              type="button"
              className="voy-resend-btn"
              onClick={handleResend}
              disabled={resending}
            >
              {resending ? 'Sending...' : 'Resend OTP'}
            </button>
          )}
        </div>

        <button
          type="submit"
          className="voy-auth-primary-btn"
          disabled={!isComplete || submitting}
        >
          <span>{submitting ? 'Verifying...' : ctaLabel}</span>
          {!submitting && <ArrowRight size={18} />}
        </button>
      </form>

      {purpose === 'login' && (
        <>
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
        </>
      )}
    </div>
  );
};

export default VerifyOTP;
