import { validationResult } from 'express-validator';
import * as authService from '../services/authService.js';
import { AppError } from '../middleware/errorMiddleware.js';

const buildCookieOptions = (rememberMe = false) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000,
});

export const sendEmailOtp = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return next(new AppError(errors.array()[0].msg, 400));
    }

    const { email } = req.body;
    const result = await authService.sendUserLoginOtp({ email });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const verifyEmailOtp = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return next(new AppError(errors.array()[0].msg, 400));
    }

    const { challengeId, email, otp } = req.body;
    const result = await authService.verifyUserLoginOtp({
      challengeId,
      email,
      otp,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    res.cookie('voyantra_token', result.token, buildCookieOptions(false));
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const resendEmailOtp = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return next(new AppError(errors.array()[0].msg, 400));
    }

    const { email, purpose = 'login' } = req.body;
    const result = await authService.resendPurposeOtp({ email, purpose });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export default {
  sendEmailOtp,
  verifyEmailOtp,
  resendEmailOtp,
};
