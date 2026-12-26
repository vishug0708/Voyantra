import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { body } from 'express-validator';
import {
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
} from '../controllers/authController.js';
import {
  sendEmailOtp,
  verifyEmailOtp,
  resendEmailOtp,
} from '../controllers/otpController.js';
import { authenticate, optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
});

const otpRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many OTP requests. Please wait before trying again.' },
});

router.post(
  '/login',
  authRateLimiter,
  [
    body('password').notEmpty().withMessage('Password is required.'),
    body().custom((val) => {
      if (!val.identifier && !val.email) {
        throw new Error('Email or username is required.');
      }
      return true;
    }),
  ],
  login
);

router.post(
  '/register',
  authRateLimiter,
  [
    body('fullName').trim().notEmpty().withMessage('Full name is required.'),
    body('username')
      .trim()
      .matches(/^[a-zA-Z0-9_]{4,30}$/)
      .withMessage('Username must be 4–30 characters using letters, numbers, or underscores.'),
    body('email').isEmail().withMessage('Valid email address is required.'),
    body('mobile').notEmpty().withMessage('Mobile number is required.'),
    body('password')
      .isLength({ min: 15 })
      .withMessage('Password must be at least 15 characters long.'),
    body('confirmPassword').notEmpty().withMessage('Please confirm your password.'),
    body('termsAccepted')
      .custom((v) => v === true || v === 'true')
      .withMessage('You must accept the Terms and Privacy Policy.'),
  ],
  register
);

router.post(
  '/register/verify-email',
  otpRateLimiter,
  [
    body('challengeId').notEmpty().withMessage('Verification challenge ID is required.'),
    body('email').isEmail().withMessage('Valid email is required.'),
    body('otp').matches(/^\d{6}$/).withMessage('Enter a valid 6-digit OTP.'),
  ],
  verifyRegistrationEmail
);

router.post(
  '/email-otp/send',
  otpRateLimiter,
  [body('email').isEmail().withMessage('Valid email address is required.')],
  sendEmailOtp
);

router.post(
  '/email-otp/verify',
  otpRateLimiter,
  [
    body('challengeId').notEmpty().withMessage('Verification challenge ID is required.'),
    body('email').isEmail().withMessage('Valid email address is required.'),
    body('otp').matches(/^\d{6}$/).withMessage('Enter a valid 6-digit OTP.'),
  ],
  verifyEmailOtp
);

router.post(
  '/email-otp/resend',
  otpRateLimiter,
  [
    body('email').isEmail().withMessage('Valid email address is required.'),
    body('purpose').optional().isIn(['login', 'registration', 'forgot_password']),
  ],
  resendEmailOtp
);

router.post('/google', authRateLimiter, googleAuth);

router.post(
  '/google/complete-profile',
  authRateLimiter,
  [
    body('idToken').notEmpty().withMessage('Google token is required.'),
    body('username')
      .trim()
      .matches(/^[a-zA-Z0-9_]{4,30}$/)
      .withMessage('Username must be 4–30 characters using letters, numbers, or underscores.'),
    body('mobile').notEmpty().withMessage('Mobile number is required.'),
    body('termsAccepted')
      .custom((v) => v === true || v === 'true')
      .withMessage('You must accept the Terms and Privacy Policy.'),
  ],
  completeGoogleProfile
);

router.post(
  '/forgot-password',
  otpRateLimiter,
  [body('email').isEmail().withMessage('Valid email address is required.')],
  forgotPassword
);

router.post(
  '/forgot-password/verify-otp',
  otpRateLimiter,
  [
    body('challengeId').notEmpty().withMessage('Verification challenge ID is required.'),
    body('email').isEmail().withMessage('Valid email address is required.'),
    body('otp').matches(/^\d{6}$/).withMessage('Enter a valid 6-digit OTP.'),
  ],
  verifyForgotPasswordOtp
);

router.post(
  '/reset-password',
  authRateLimiter,
  [
    body('resetToken').notEmpty().withMessage('Reset authorization token is required.'),
    body('newPassword')
      .isLength({ min: 15 })
      .withMessage('New password must be at least 15 characters long.'),
    body('confirmPassword').notEmpty().withMessage('Please confirm your new password.'),
  ],
  resetPassword
);

router.post('/logout', optionalAuth, logout);
router.get('/me', authenticate, getMe);

export default router;
