import api from './api';

export const loginWithPassword = (payload) => api.post('/auth/login', payload);

export const registerUser = (payload) => api.post('/auth/register', payload);

export const verifyRegistrationEmail = (payload) =>
  api.post('/auth/register/verify-email', payload);

export const sendEmailOtp = (payload) => api.post('/auth/email-otp/send', payload);

export const verifyEmailOtp = (payload) => api.post('/auth/email-otp/verify', payload);

export const resendEmailOtp = (payload) => api.post('/auth/email-otp/resend', payload);

export const googleLogin = (payload) => api.post('/auth/google', payload);

export const completeGoogleProfile = (payload) =>
  api.post('/auth/google/complete-profile', payload);

export const forgotPassword = (payload) => api.post('/auth/forgot-password', payload);

export const verifyForgotPasswordOtp = (payload) =>
  api.post('/auth/forgot-password/verify-otp', payload);

export const resetPassword = (payload) => api.post('/auth/reset-password', payload);

export const getCurrentUser = (config = {}) => api.get('/auth/me', config);

export const logoutUser = () => api.post('/auth/logout');

export default {
  loginWithPassword,
  registerUser,
  verifyRegistrationEmail,
  sendEmailOtp,
  verifyEmailOtp,
  resendEmailOtp,
  googleLogin,
  completeGoogleProfile,
  forgotPassword,
  verifyForgotPasswordOtp,
  resetPassword,
  getCurrentUser,
  logoutUser,
};
