import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import {
  User,
  AuthIdentity,
  LoginHistory,
  PasswordResetToken,
  PendingRegistration,
  UserSession,
} from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { normalizeRole } from '../middleware/roleMiddleware.js';
import * as otpService from './otpService.js';
import * as emailService from './emailService.js';

const googleClient = process.env.GOOGLE_CLIENT_ID
  ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
  : null;

const VALID_GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

const getRedirectRouteForRole = (role) => {
  const normalized = normalizeRole(role);
  switch (normalized) {
    case 'super_admin':
      return '/super-admin/dashboard';
    case 'hotel_partner':
      return '/hotel-partner/dashboard';
    case 'guide':
      return '/guide/dashboard';
    case 'travel_agency':
      return '/travel-agency/dashboard';
    case 'user':
    default:
      return null;
  }
};

export const sanitizeUser = (user) => ({
  id: String(user._id || user.id),
  legacyId: user.legacyId ?? (typeof user.id === 'number' ? user.id : null),
  fullName: user.fullName || user.full_name,
  firstName:
    user.firstName ||
    user.first_name ||
    String(user.fullName || user.full_name || '').split(' ')[0] ||
    '',
  lastName: user.lastName || user.last_name || '',
  username: user.username || null,
  email: user.email,
  mobile: user.mobile || user.phone || null,
  avatarUrl: user.profileImage || user.avatarUrl || user.profile_image || user.avatar_url || null,
  role: normalizeRole(user.role),
  isVerified: Boolean(
    user.emailVerifiedAt || user.email_verified_at || user.isVerified || user.is_verified
  ),
  redirectTo: getRedirectRouteForRole(user.role),
});

const signSessionJwt = ({ user, sessionId, rememberMe = false }) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured.', 500);
  }
  const expiresIn = rememberMe ? '30d' : process.env.JWT_EXPIRES_IN || '7d';
  return jwt.sign(
    {
      userId: String(user._id || user.id),
      sessionId,
      role: normalizeRole(user.role),
      email: user.email,
    },
    secret,
    { expiresIn }
  );
};

const createUserSession = async ({
  user,
  rememberMe = false,
  ipAddress = null,
  userAgent = null,
}) => {
  const sessionId = crypto.randomUUID();
  const days = rememberMe ? 30 : 7;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const uid = user._id ?? user.id;

  await Promise.all([
    UserSession.create({
      sessionId,
      userId: uid,
      legacyUserId: user.legacyId ?? (typeof user.id === 'number' ? user.id : null),
      userAgent: userAgent ? userAgent.slice(0, 480) : null,
      ipAddress: ipAddress || null,
      rememberMe: Boolean(rememberMe),
      expiresAt,
    }),
    User.updateOne({ _id: uid }, { $set: { lastLoginAt: new Date() } }),
  ]);

  const token = signSessionJwt({ user, sessionId, rememberMe });
  return { token, sessionId };
};

const recordLoginAttempt = ({
  userId = null,
  identifier,
  authMethod,
  status,
  ipAddress = null,
  userAgent = null,
  failureReason = null,
}) => {
  // Non-blocking audit log so login response is never delayed
  void LoginHistory.create({
    userId,
    identifier: String(identifier || '').slice(0, 155),
    authMethod,
    success: status === 'success',
    ipAddress: ipAddress || null,
    userAgent: userAgent ? userAgent.slice(0, 480) : null,
    failureReason: failureReason || null,
  }).catch(() => {});
};

const dispatchOtpEmail = async ({ toEmail, fullName, otp, purpose }) => {
  const toName = fullName || 'Traveller';
  if (purpose === 'registration') {
    return emailService.sendRegistrationOTPEmail({ toEmail, toName, otpCode: otp });
  }
  if (purpose === 'password_reset') {
    return emailService.sendPasswordResetOTPEmail({ toEmail, toName, otpCode: otp });
  }
  return emailService.sendLoginOTPEmail({ toEmail, toName, otpCode: otp });
};

const isAccountActive = (user) => {
  if (!user) return false;
  const activeFlag =
    user.isActive !== undefined
      ? Boolean(user.isActive)
      : user.is_active !== undefined
        ? user.is_active === 1 || user.is_active === true
        : true;
  const statusOk = user.status ? user.status === 'active' : true;
  return activeFlag && statusOk;
};

export const normalizeMobileNumber = (countryCode = '+91', number = '') => {
  const digits = String(number || '').replace(/\D/g, '');
  const code = String(countryCode || '+91').trim();
  if (code === '+91' && !/^[6-9]\d{9}$/.test(digits)) {
    throw new AppError('Please enter a valid 10-digit Indian mobile number.', 400);
  }
  if (!/^\d{6,15}$/.test(digits)) {
    throw new AppError('Please enter a valid mobile number.', 400);
  }
  return `${code} ${digits}`;
};

export const loginWithPassword = async ({
  identifier,
  password,
  rememberMe = false,
  ipAddress = null,
  userAgent = null,
}) => {
  const t0 = Date.now();
  const cleanId = String(identifier || '').trim().toLowerCase();
  if (!cleanId || !password) {
    throw new AppError('Email/username and password are required.', 400);
  }

  const user = await User.findOne({
    $or: [{ email: cleanId }, { username: cleanId }],
  })
    .select('+passwordHash +password_hash')
    .lean();
  const tLookup = Date.now();

  const storedHash = user?.passwordHash || user?.password_hash;
  if (!user || !storedHash) {
    await recordLoginAttempt({
      identifier: cleanId,
      authMethod: 'password',
      status: 'failed',
      ipAddress,
      userAgent,
      failureReason: 'invalid_credentials',
    });
    throw new AppError('Invalid email/username or password.', 401);
  }

  if (!isAccountActive(user)) {
    await recordLoginAttempt({
      userId: user._id,
      identifier: cleanId,
      authMethod: 'password',
      status: 'blocked',
      ipAddress,
      userAgent,
      failureReason: 'account_inactive_or_blocked',
    });
    throw new AppError('Your account is currently inactive or blocked. Please contact support.', 403);
  }

  const passwordValid = await bcrypt.compare(password, storedHash);
  const tBcrypt = Date.now();
  if (!passwordValid) {
    recordLoginAttempt({
      userId: user._id,
      identifier: cleanId,
      authMethod: 'password',
      status: 'failed',
      ipAddress,
      userAgent,
      failureReason: 'wrong_password',
    });
    throw new AppError('Invalid email/username or password.', 401);
  }

  const { token } = await createUserSession({ user, rememberMe, ipAddress, userAgent });
  const tSession = Date.now();
  if (process.env.NODE_ENV !== 'test') {
    console.log(
      `[Auth] Password login timing: lookup=${tLookup - t0}ms bcrypt=${tBcrypt - tLookup}ms session=${tSession - tBcrypt}ms total=${tSession - t0}ms`
    );
  }
  recordLoginAttempt({
    userId: user._id,
    identifier: cleanId,
    authMethod: 'password',
    status: 'success',
    ipAddress,
    userAgent,
  });

  return { token, user: sanitizeUser(user), rememberMe: Boolean(rememberMe) };
};

export const initiateRegistration = async ({
  fullName,
  username,
  email,
  countryCode = '+91',
  mobile,
  password,
  confirmPassword,
  termsAccepted,
}) => {
  if (!termsAccepted) {
    throw new AppError('You must agree to the Terms and Privacy Policy to continue.', 400);
  }

  const cleanName = String(fullName || '').trim();
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (cleanName.length < 2) {
    throw new AppError('Please enter your full name.', 400);
  }
  if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
    throw new AppError('Username must be 3–30 characters using letters, numbers, or underscores.', 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please enter a valid email address.', 400);
  }
  if (!password || password.length < 15) {
    throw new AppError('Password must be at least 15 characters long.', 400);
  }
  if (password !== confirmPassword) {
    throw new AppError('Password and Confirm password do not match.', 400);
  }

  const formattedMobile = normalizeMobileNumber(countryCode, mobile);

  await PendingRegistration.deleteMany({ expiresAt: { $lt: new Date() } });

  const existing = await User.findOne({
    $or: [{ email: cleanEmail }, { username: cleanUsername }],
  })
    .select('email username')
    .lean();

  if (existing) {
    if (existing.email === cleanEmail) {
      throw new AppError('An account with this email already exists. Please log in.', 409);
    }
    throw new AppError('This username is already taken. Please choose another.', 409);
  }

  await otpService.checkResendCooldown({ email: cleanEmail, purpose: 'registration' });

  const passwordHash = await bcrypt.hash(password, 12);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  const pending = await PendingRegistration.findOneAndUpdate(
    { email: cleanEmail },
    {
      $set: {
        fullName: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        mobile: formattedMobile,
        countryCode,
        passwordHash,
        termsAcceptedAt: new Date(),
        expiresAt,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  const otpChallenge = await otpService.createOtpChallenge({
    email: cleanEmail,
    purpose: 'registration',
    pendingRegistrationId: pending._id,
  });

  await dispatchOtpEmail({
    toEmail: cleanEmail,
    fullName: cleanName,
    otp: otpChallenge.otp,
    purpose: 'registration',
  });

  return {
    challengeId: otpChallenge.challengeId,
    email: cleanEmail,
    maskedEmail: otpChallenge.maskedEmail,
    expiresAt: otpChallenge.expiresAt,
    resendAvailableAt: otpChallenge.resendAvailableAt,
    resendSeconds: otpChallenge.resendSeconds,
  };
};

export const verifyRegistrationEmail = async ({
  challengeId,
  email,
  otp,
  ipAddress = null,
  userAgent = null,
}) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  await otpService.verifyAndConsumeOtp({
    challengeId,
    email: cleanEmail,
    purpose: 'registration',
    otp,
  });

  const pending = await PendingRegistration.findOne({ email: cleanEmail }).lean();
  if (!pending) {
    throw new AppError('Registration session expired. Please submit your details again.', 400);
  }

  const nameParts = pending.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || pending.fullName;
  const lastName = nameParts.slice(1).join(' ');

  const newUser = await User.create({
    fullName: pending.fullName,
    firstName,
    lastName,
    username: pending.username,
    email: pending.email,
    mobile: pending.mobile,
    countryCode: pending.countryCode || '+91',
    passwordHash: pending.passwordHash,
    role: 'user',
    status: 'active',
    isActive: true,
    isVerified: true,
    emailVerifiedAt: new Date(),
    termsAcceptedAt: pending.termsAcceptedAt || new Date(),
  });

  await PendingRegistration.deleteOne({ _id: pending._id });

  const { token } = await createUserSession({ user: newUser, ipAddress, userAgent });

  emailService
    .sendWelcomeEmail({ toEmail: newUser.email, toName: newUser.fullName })
    .catch(() => {});

  return { token, user: sanitizeUser(newUser) };
};

export const sendUserLoginOtp = async ({ email }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please enter a valid email address.', 400);
  }

  const user = await User.findOne({ email: cleanEmail }).lean();
  if (!user) {
    throw new AppError('No account found with this email address. Please create an account first.', 404);
  }
  if (!isAccountActive(user)) {
    throw new AppError('Your account is currently inactive or blocked.', 403);
  }
  if (normalizeRole(user.role) !== 'user') {
    throw new AppError(
      'Email OTP login is available for user accounts only. Please log in with your email/username and password.',
      403
    );
  }

  await otpService.checkResendCooldown({ email: cleanEmail, purpose: 'login' });

  const otpChallenge = await otpService.createOtpChallenge({
    email: cleanEmail,
    purpose: 'login',
    userId: user._id,
  });

  await dispatchOtpEmail({
    toEmail: cleanEmail,
    fullName: user.firstName || user.fullName,
    otp: otpChallenge.otp,
    purpose: 'login',
  });

  return {
    challengeId: otpChallenge.challengeId,
    email: cleanEmail,
    maskedEmail: otpChallenge.maskedEmail,
    expiresAt: otpChallenge.expiresAt,
    resendAvailableAt: otpChallenge.resendAvailableAt,
    resendSeconds: otpChallenge.resendSeconds,
  };
};

export const verifyUserLoginOtp = async ({
  challengeId,
  email,
  otp,
  rememberMe = false,
  ipAddress = null,
  userAgent = null,
}) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  await otpService.verifyAndConsumeOtp({
    challengeId,
    email: cleanEmail,
    purpose: 'login',
    otp,
  });

  const user = await User.findOne({ email: cleanEmail }).lean();
  if (!user || !isAccountActive(user)) {
    throw new AppError('Account not found or inactive.', 403);
  }
  if (normalizeRole(user.role) !== 'user') {
    throw new AppError('Email OTP login is restricted to user accounts.', 403);
  }

  const { token } = await createUserSession({ user, rememberMe, ipAddress, userAgent });
  await recordLoginAttempt({
    userId: user._id,
    identifier: cleanEmail,
    authMethod: 'email_otp',
    status: 'success',
    ipAddress,
    userAgent,
  });

  return { token, user: sanitizeUser(user) };
};

export const resendPurposeOtp = async ({ email, purpose }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  await otpService.checkResendCooldown({ email: cleanEmail, purpose });

  if (purpose === 'registration') {
    const pending = await PendingRegistration.findOne({ email: cleanEmail }).lean();
    if (!pending) {
      throw new AppError('Registration session expired. Please submit the form again.', 400);
    }
    const otpChallenge = await otpService.createOtpChallenge({
      email: cleanEmail,
      purpose,
      pendingRegistrationId: pending._id,
    });
    await dispatchOtpEmail({
      toEmail: cleanEmail,
      fullName: pending.fullName,
      otp: otpChallenge.otp,
      purpose,
    });
    return otpChallenge;
  }

  const user = await User.findOne({ email: cleanEmail }).lean();
  if (!user || !isAccountActive(user)) {
    throw new AppError('Unable to resend verification code for this email.', 400);
  }
  if (purpose === 'login' && normalizeRole(user.role) !== 'user') {
    throw new AppError('Email OTP login is available for user accounts only.', 403);
  }

  const otpChallenge = await otpService.createOtpChallenge({
    email: cleanEmail,
    purpose,
    userId: user._id,
  });
  await dispatchOtpEmail({
    toEmail: cleanEmail,
    fullName: user.firstName || user.fullName,
    otp: otpChallenge.otp,
    purpose,
  });
  return otpChallenge;
};

const verifyGoogleToken = async (idToken) => {
  if (!googleClient || !process.env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google OAuth is not configured on the server.', 500);
  }
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload || !VALID_GOOGLE_ISSUERS.has(payload.iss) || !payload.email_verified) {
    throw new AppError('Unable to verify your Google account.', 401);
  }
  return payload;
};

export const authenticateWithGoogle = async ({ idToken, ipAddress = null, userAgent = null }) => {
  const payload = await verifyGoogleToken(idToken);
  const googleSub = payload.sub;
  const cleanEmail = String(payload.email || '').trim().toLowerCase();

  let user = null;
  const identity = await AuthIdentity.findOne({
    provider: 'google',
    providerUserId: googleSub,
  }).lean();

  if (identity) {
    user = await User.findById(identity.userId).lean();
  }

  if (!user) {
    user = await User.findOne({ $or: [{ googleId: googleSub }, { google_id: googleSub }] }).lean();
    if (user) {
      await AuthIdentity.updateOne(
        { provider: 'google', providerUserId: googleSub },
        { $set: { userId: user._id, providerEmail: cleanEmail } },
        { upsert: true }
      );
    }
  }

  if (user) {
    if (!isAccountActive(user)) {
      throw new AppError('Your account is currently inactive or blocked.', 403);
    }
    if (normalizeRole(user.role) !== 'user') {
      throw new AppError('Partner and admin accounts must log in with email/username and password.', 403);
    }
    const { token } = await createUserSession({ user, ipAddress, userAgent });
    await recordLoginAttempt({
      userId: user._id,
      identifier: cleanEmail,
      authMethod: 'google',
      status: 'success',
      ipAddress,
      userAgent,
    });
    return { needsProfileCompletion: false, token, user: sanitizeUser(user) };
  }

  const existingByEmail = await User.findOne({ email: cleanEmail }).lean();
  if (existingByEmail) {
    if (!isAccountActive(existingByEmail)) {
      throw new AppError('Your account is currently inactive or blocked.', 403);
    }
    if (normalizeRole(existingByEmail.role) !== 'user') {
      throw new AppError('Google sign-in is available for user accounts only.', 403);
    }

    await User.updateOne(
      { _id: existingByEmail._id },
      {
        $set: {
          googleId: googleSub,
          isVerified: true,
          emailVerifiedAt: existingByEmail.emailVerifiedAt || new Date(),
          profileImage: existingByEmail.profileImage || payload.picture || null,
        },
      }
    );

    await AuthIdentity.updateOne(
      { provider: 'google', providerUserId: googleSub },
      { $set: { userId: existingByEmail._id, providerEmail: cleanEmail } },
      { upsert: true }
    );

    const { token } = await createUserSession({ user: existingByEmail, ipAddress, userAgent });
    return { needsProfileCompletion: false, token, user: sanitizeUser(existingByEmail) };
  }

  return {
    needsProfileCompletion: true,
    googleProfile: {
      email: cleanEmail,
      fullName: payload.name || cleanEmail.split('@')[0],
      avatarUrl: payload.picture || null,
    },
  };
};

export const completeGoogleProfile = async ({
  idToken,
  username,
  countryCode = '+91',
  mobile,
  termsAccepted,
  ipAddress = null,
  userAgent = null,
}) => {
  if (!termsAccepted) {
    throw new AppError('You must agree to the Terms and Privacy Policy to continue.', 400);
  }
  const payload = await verifyGoogleToken(idToken);
  const googleSub = payload.sub;
  const cleanEmail = String(payload.email || '').trim().toLowerCase();
  const cleanUsername = String(username || '').trim().toLowerCase();

  if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
    throw new AppError('Username must be 3–30 characters using letters, numbers, or underscores.', 400);
  }

  const formattedMobile = normalizeMobileNumber(countryCode, mobile);

  const dup = await User.findOne({
    $or: [{ username: cleanUsername }, { email: cleanEmail }],
  }).lean();
  if (dup) {
    throw new AppError('Username or email is already registered.', 409);
  }

  const fullName = payload.name || cleanUsername;
  const nameParts = fullName.trim().split(/\s+/);
  const firstName = payload.given_name || nameParts[0] || fullName;
  const lastName = payload.family_name || nameParts.slice(1).join(' ');

  const newUser = await User.create({
    fullName,
    firstName,
    lastName,
    username: cleanUsername,
    email: cleanEmail,
    mobile: formattedMobile,
    countryCode,
    googleId: googleSub,
    profileImage: payload.picture || null,
    role: 'user',
    status: 'active',
    isActive: true,
    isVerified: true,
    emailVerifiedAt: new Date(),
    termsAcceptedAt: new Date(),
  });

  await AuthIdentity.create({
    userId: newUser._id,
    provider: 'google',
    providerUserId: googleSub,
    providerEmail: cleanEmail,
  });

  const { token } = await createUserSession({ user: newUser, ipAddress, userAgent });
  emailService.sendWelcomeEmail({ toEmail: cleanEmail, toName: fullName }).catch(() => {});

  return { token, user: sanitizeUser(newUser) };
};

export const initiateForgotPassword = async ({ email }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please enter a valid email address.', 400);
  }

  const user = await User.findOne({ email: cleanEmail }).lean();
  if (!user) {
    throw new AppError('No account found with this email address.', 404);
  }
  if (!isAccountActive(user)) {
    throw new AppError('Your account is currently inactive or blocked.', 403);
  }

  await otpService.checkResendCooldown({ email: cleanEmail, purpose: 'password_reset' });

  const otpChallenge = await otpService.createOtpChallenge({
    email: cleanEmail,
    purpose: 'password_reset',
    userId: user._id,
  });

  await dispatchOtpEmail({
    toEmail: cleanEmail,
    fullName: user.firstName || user.fullName,
    otp: otpChallenge.otp,
    purpose: 'password_reset',
  });

  return {
    challengeId: otpChallenge.challengeId,
    email: cleanEmail,
    maskedEmail: otpChallenge.maskedEmail,
    expiresAt: otpChallenge.expiresAt,
    resendAvailableAt: otpChallenge.resendAvailableAt,
    resendSeconds: otpChallenge.resendSeconds,
  };
};

export const verifyForgotPasswordOtp = async ({ challengeId, email, otp }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const record = await otpService.verifyAndConsumeOtp({
    challengeId,
    email: cleanEmail,
    purpose: 'password_reset',
    otp,
  });

  const resetToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await PasswordResetToken.create({
    userId: record.userId,
    tokenHash,
    expiresAt,
  });

  return { resetToken, expiresAt: expiresAt.toISOString() };
};

export const resetPasswordWithToken = async ({
  resetToken,
  newPassword,
  confirmPassword,
}) => {
  if (!resetToken) {
    throw new AppError('Reset token is required.', 400);
  }
  if (!newPassword || newPassword.length < 15) {
    throw new AppError('New password must be at least 15 characters long.', 400);
  }
  if (newPassword !== confirmPassword) {
    throw new AppError('Password and Confirm password do not match.', 400);
  }

  const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
  const rec = await PasswordResetToken.findOne({
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!rec) {
    throw new AppError('Password reset link or token has expired. Please try again.', 400);
  }

  const user = await User.findById(rec.userId).lean();
  if (!user) {
    throw new AppError('User account not found.', 404);
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await User.updateOne({ _id: rec.userId }, { $set: { passwordHash } });
  await PasswordResetToken.updateOne({ _id: rec._id }, { $set: { usedAt: new Date() } });
  await UserSession.updateMany(
    { userId: rec.userId, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  emailService
    .sendPasswordChangedEmail({
      toEmail: user.email,
      toName: user.firstName || user.fullName,
    })
    .catch(() => {});

  return { message: 'Password updated successfully. You can now log in.' };
};

export const revokeSession = async (sessionId) => {
  if (!sessionId) return;
  await UserSession.updateOne({ sessionId }, { $set: { revokedAt: new Date() } });
};

export default {
  sanitizeUser,
  loginWithPassword,
  initiateRegistration,
  verifyRegistrationEmail,
  sendUserLoginOtp,
  verifyUserLoginOtp,
  resendPurposeOtp,
  authenticateWithGoogle,
  completeGoogleProfile,
  initiateForgotPassword,
  verifyForgotPasswordOtp,
  resetPasswordWithToken,
  revokeSession,
};
