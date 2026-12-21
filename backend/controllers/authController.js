import { validationResult } from 'express-validator';
import * as authService from '../services/authService.js';
import { AppError } from '../middleware/errorMiddleware.js';

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

export const register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return next(new AppError(errors.array()[0].msg, 400));
    }
    const { fullName, email, password, role } = req.body;
    const result = await authService.registerUser({ fullName, email, password, role });
    res.cookie('voyantra_token', result.token, cookieOptions());
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return next(new AppError(errors.array()[0].msg, 400));
    }
    const { email, password } = req.body;
    const result = await authService.loginUser({ email, password });
    res.cookie('voyantra_token', result.token, cookieOptions());
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const googleAuth = async (req, res, next) => {
  try {
    const { idToken, role } = req.body;
    if (!idToken) {
      return next(new AppError('Google ID token is required.', 400));
    }
    const result = await authService.googleLogin({ idToken, role });
    res.cookie('voyantra_token', result.token, cookieOptions());
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const logout = (_req, res) => {
  res.clearCookie('voyantra_token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });
  res.json({ success: true, message: 'Logged out successfully.' });
};

export const getMe = (req, res) => {
  res.json({
    success: true,
    data: {
      user: {
        id: req.user.id,
        fullName: req.user.full_name,
        firstName: req.user.first_name,
        lastName: req.user.last_name,
        email: req.user.email,
        avatarUrl: req.user.avatar_url,
        phone: req.user.phone,
        role: req.user.role,
        isVerified: Boolean(req.user.is_verified),
      },
    },
  });
};

export default { register, login, googleAuth, logout, getMe };
