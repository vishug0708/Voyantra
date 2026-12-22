import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { setUnauthorizedHandler } from '../services/api';
import * as authApi from '../services/authService';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate();

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('voyantra_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('voyantra_token')));
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalView, setAuthModalView] = useState('login');
  const [otpContext, setOtpContext] = useState(null);
  const [googlePendingData, setGooglePendingData] = useState(null);
  const [resetToken, setResetToken] = useState(null);
  const postAuthOptionsRef = useRef(null);

  const clearSession = useCallback(() => {
    localStorage.removeItem('voyantra_token');
    localStorage.removeItem('voyantra_user');
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
  }, [clearSession]);

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem('voyantra_token');

    if (!token) {
      return () => controller.abort();
    }

    authApi
      .getCurrentUser({ signal: controller.signal })
      .then((res) => {
        if (res.data?.data?.user) {
          setUser(res.data.data.user);
          localStorage.setItem('voyantra_user', JSON.stringify(res.data.data.user));
        }
      })
      .catch(() => {
        clearSession();
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [clearSession]);

  const persistAuth = useCallback(
    (data, toastMessage) => {
      if (data?.token) {
        localStorage.setItem('voyantra_token', data.token);
      }
      if (data?.user) {
        localStorage.setItem('voyantra_user', JSON.stringify(data.user));
        setUser(data.user);
        setAuthModalOpen(false);
        setOtpContext(null);
        setGooglePendingData(null);
        setResetToken(null);
        toast.success(toastMessage || `Welcome back, ${data.user.firstName}!`);

        const postOpts = postAuthOptionsRef.current;
        postAuthOptionsRef.current = null;
        if (postOpts?.onSuccess) {
          postOpts.onSuccess(data.user);
        }
        if (!postOpts?.stayOnPage && data.user.redirectTo) {
          navigate(data.user.redirectTo);
        }
      }
    },
    [navigate]
  );

  const loginWithPassword = async ({ identifier, password, rememberMe }) => {
    const res = await authApi.loginWithPassword({ identifier, password, rememberMe });
    persistAuth(res.data.data);
    return res.data.data.user;
  };

  const initiateRegistration = async (payload) => {
    const res = await authApi.registerUser(payload);
    const data = res.data.data;
    setOtpContext({
      purpose: 'registration',
      email: data.email,
      maskedEmail: data.maskedEmail,
      challengeId: data.challengeId,
      resendSeconds: data.resendSeconds || 60,
    });
    setAuthModalView('verify-otp');
    toast.success('Verification code sent to your email.');
    return data;
  };

  const sendLoginOtp = async (email) => {
    const res = await authApi.sendEmailOtp({ email });
    const data = res.data.data;
    setOtpContext({
      purpose: 'login',
      email: data.email,
      maskedEmail: data.maskedEmail,
      challengeId: data.challengeId,
      resendSeconds: data.resendSeconds || 60,
    });
    setAuthModalView('verify-otp');
    toast.success('If eligible, a 6-digit code has been sent to your email.');
    return data;
  };

  const initiateForgotPassword = async (email) => {
    const res = await authApi.forgotPassword({ email });
    const data = res.data.data;
    setOtpContext({
      purpose: 'forgot_password',
      email: data.email,
      maskedEmail: data.maskedEmail,
      challengeId: data.challengeId,
      resendSeconds: data.resendSeconds || 60,
    });
    setAuthModalView('verify-otp');
    toast.success('Verification code sent to your email.');
    return data;
  };

  const verifyOtpChallenge = async (otp) => {
    if (!otpContext?.challengeId || !otpContext?.email) {
      throw new Error('Verification session expired. Please request a new OTP.');
    }

    const { purpose, challengeId, email } = otpContext;

    if (purpose === 'registration') {
      const res = await authApi.verifyRegistrationEmail({ challengeId, email, otp });
      persistAuth(res.data.data, 'Account created & verified! Welcome to VOYANTRA.');
      return res.data.data;
    }

    if (purpose === 'forgot_password') {
      const res = await authApi.verifyForgotPasswordOtp({ challengeId, email, otp });
      setResetToken(res.data.data.resetToken);
      setAuthModalView('reset-password');
      toast.success('Email verified. Please set your new password.');
      return res.data.data;
    }

    const res = await authApi.verifyEmailOtp({ challengeId, email, otp });
    persistAuth(res.data.data);
    return res.data.data;
  };

  const resendOtpChallenge = async () => {
    if (!otpContext?.email || !otpContext?.purpose) {
      throw new Error('No active verification request.');
    }
    const res = await authApi.resendEmailOtp({
      email: otpContext.email,
      purpose: otpContext.purpose,
    });
    const data = res.data.data;
    setOtpContext((prev) => ({
      ...prev,
      challengeId: data.challengeId,
      maskedEmail: data.maskedEmail,
      resendSeconds: data.resendSeconds || 60,
    }));
    return data;
  };

  const completePasswordReset = async ({ newPassword, confirmPassword }) => {
    const res = await authApi.resetPassword({
      resetToken,
      newPassword,
      confirmPassword,
    });
    setResetToken(null);
    setOtpContext(null);
    setAuthModalView('login');
    toast.success(res.data?.data?.message || 'Password updated! Please log in.');
    return res.data.data;
  };

  const handleGoogleCredential = async (idToken) => {
    const res = await authApi.googleLogin({ idToken });
    const data = res.data.data;
    if (data.needsProfileCompletion) {
      setGooglePendingData({
        idToken,
        email: data.googleProfile?.email,
        fullName: data.googleProfile?.fullName,
      });
      setAuthModalView('complete-google-profile');
      return data;
    }
    persistAuth(data);
    return data.user;
  };

  const completeGoogleSignup = async ({ username, countryCode, mobile, termsAccepted }) => {
    if (!googlePendingData?.idToken) {
      throw new Error('Google sign-in session expired.');
    }
    const res = await authApi.completeGoogleProfile({
      idToken: googlePendingData.idToken,
      username,
      countryCode,
      mobile,
      termsAccepted,
    });
    persistAuth(res.data.data, 'Welcome to VOYANTRA!');
    return res.data.data.user;
  };

  const logout = async () => {
    try {
      await authApi.logoutUser();
    } catch {
      // Clear local session regardless of network response
    } finally {
      clearSession();
      toast.success('You have been logged out.');
    }
  };

  const openLoginModal = (view = 'login', options = null) => {
    const normalizedView = view === 'register' ? 'create-account' : view;
    postAuthOptionsRef.current = options;
    setAuthModalView(normalizedView);
    setAuthModalOpen(true);
  };

  const closeLoginModal = () => {
    postAuthOptionsRef.current = null;
    setAuthModalOpen(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        authModalOpen,
        authModalView,
        setAuthModalView,
        otpContext,
        setOtpContext,
        googlePendingData,
        openLoginModal,
        closeLoginModal,
        loginWithPassword,
        initiateRegistration,
        sendLoginOtp,
        initiateForgotPassword,
        verifyOtpChallenge,
        resendOtpChallenge,
        completePasswordReset,
        handleGoogleCredential,
        completeGoogleSignup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};

export default AuthContext;
