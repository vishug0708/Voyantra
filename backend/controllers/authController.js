import { validationResult } from 'express-validator';
import * as authService from '../services/authService.js';
import { AppError } from '../middleware/errorMiddleware.js';

const buildCookieOptions = (rememberMe = false) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000,
});

const validateRequest = (req, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    next(new AppError(errors.array()[0].msg, 400));
    return false;
  }
  return true;
};

export const login = async (req, res, next) => {
  try {
    if (!validateRequest(req, next)) return;
    const { identifier, email, password, rememberMe } = req.body;
    const result = await authService.loginWithPassword({
      identifier: identifier || email,
      password,
      rememberMe: Boolean(rememberMe),
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.cookie('voyantra_token', result.token, buildCookieOptions(Boolean(rememberMe)));
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const register = async (req, res, next) => {
  try {
    if (!validateRequest(req, next)) return;
    const result = await authService.initiateRegistration(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const verifyRegistrationEmail = async (req, res, next) => {
  try {
    if (!validateRequest(req, next)) return;
    const { challengeId, email, otp } = req.body;
    const result = await authService.verifyRegistrationEmail({
      challengeId,
      email,
      otp,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.cookie('voyantra_token', result.token, buildCookieOptions(false));
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const googleAuth = async (req, res, next) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return next(new AppError('Google ID token is required.', 400));
    }
    const result = await authService.authenticateWithGoogle({
      idToken,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    if (result.token) {
      res.cookie('voyantra_token', result.token, buildCookieOptions(false));
    }
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const completeGoogleProfile = async (req, res, next) => {
  try {
    if (!validateRequest(req, next)) return;
    const result = await authService.completeGoogleProfile({
      ...req.body,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.cookie('voyantra_token', result.token, buildCookieOptions(false));
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const forgotPassword = async (req, res, next) => {
  try {
    if (!validateRequest(req, next)) return;
    const result = await authService.initiateForgotPassword({ email: req.body.email });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const verifyForgotPasswordOtp = async (req, res, next) => {
  try {
    if (!validateRequest(req, next)) return;
    const { challengeId, email, otp } = req.body;
    const result = await authService.verifyForgotPasswordOtp({ challengeId, email, otp });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    if (!validateRequest(req, next)) return;
    const { resetToken, newPassword, confirmPassword } = req.body;
    const result = await authService.resetPasswordWithToken({
      resetToken,
      newPassword,
      confirmPassword,
    });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const logout = async (req, res, next) => {
  try {
    await authService.revokeSession(req.sessionId || null);
    res.clearCookie('voyantra_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    });
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch (error) {
    next(error);
  }
};

export const getMe = (req, res) => {
  res.json({
    success: true,
    data: {
      user: authService.sanitizeUser(req.user),
    },
  });
};

export default {
  login,
  register,
  verifyRegistrationEmail,
  googleAuth,
  completeGoogleProfile,
  forgotPassword,
  verifyForgotPasswordOtp,
  resetPassword,
  logout,
  getMe,
};
