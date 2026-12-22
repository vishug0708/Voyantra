import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import pool from '../config/database.js';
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
  id: user.id,
  fullName: user.full_name,
  firstName: user.first_name,
  lastName: user.last_name,
  username: user.username || null,
  email: user.email,
  mobile: user.mobile || user.phone || null,
  avatarUrl: user.profile_image || user.avatar_url || null,
  role: normalizeRole(user.role),
  isVerified: Boolean(user.email_verified_at || user.is_verified),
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
      userId: user.id,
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
  connection = pool,
}) => {
  const sessionId = crypto.randomUUID();
  const days = rememberMe ? 30 : 7;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  await connection.query(
    `INSERT INTO user_sessions (session_id, user_id, user_agent, ip_address, remember_me, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [sessionId, user.id, userAgent ? userAgent.slice(0, 480) : null, ipAddress || null, rememberMe ? 1 : 0, expiresAt]
  );

  await connection.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

  const token = signSessionJwt({ user, sessionId, rememberMe });
  return { token, sessionId };
};

const recordLoginAttempt = async ({
  userId = null,
  identifier,
  authMethod,
  status,
  ipAddress = null,
  userAgent = null,
  failureReason = null,
}) => {
  try {
    await pool.query(
      `INSERT INTO login_history (user_id, identifier, auth_method, status, ip_address, user_agent, failure_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        String(identifier || '').slice(0, 155),
        authMethod,
        status,
        ipAddress || null,
        userAgent ? userAgent.slice(0, 480) : null,
        failureReason || null,
      ]
    );
  } catch {
    // Non-blocking audit log
  }
};

const isAccountActive = (user) =>
  Boolean(user && user.is_active === 1 && (user.status ? user.status === 'active' : true));

export const normalizeMobileNumber = (countryCode = '+91', number = '') => {
  const digits = String(number || '').replace(/\D/g, '');
  const code = String(countryCode || '+91').trim();
  if (code === '+91' && !/^[6-9]\d{9}$/.test(digits)) {
    throw new AppError('Please enter a valid 10-digit Indian mobile number.', 400);
  }
  if (digits.length < 7 || digits.length > 15) {
    throw new AppError('Please enter a valid mobile number.', 400);
  }
  return `${code}${digits}`;
};

// 1. Email or Username + Password Login (All 5 roles)
export const loginWithPassword = async ({
  identifier,
  password,
  rememberMe = false,
  ipAddress = null,
  userAgent = null,
}) => {
  const normalized = String(identifier || '').trim().toLowerCase();
  if (!normalized || !password) {
    throw new AppError('Email or username and password are required.', 400);
  }

  const [rows] = await pool.query(
    `SELECT * FROM users
     WHERE LOWER(email) = ? OR LOWER(username) = ?
     LIMIT 1`,
    [normalized, normalized]
  );

  const user = rows[0];
  if (!user || !user.password_hash) {
    await recordLoginAttempt({
      identifier: normalized,
      authMethod: 'password',
      status: 'failed',
      ipAddress,
      userAgent,
      failureReason: 'account_not_found_or_no_password',
    });
    throw new AppError('Invalid credentials. Please check your email/username and password.', 401);
  }

  if (!isAccountActive(user)) {
    await recordLoginAttempt({
      userId: user.id,
      identifier: normalized,
      authMethod: 'password',
      status: 'blocked',
      ipAddress,
      userAgent,
      failureReason: `account_${user.status || 'inactive'}`,
    });
    throw new AppError('Your account is currently inactive or suspended. Please contact support.', 403);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    await recordLoginAttempt({
      userId: user.id,
      identifier: normalized,
      authMethod: 'password',
      status: 'failed',
      ipAddress,
      userAgent,
      failureReason: 'incorrect_password',
    });
    throw new AppError('Invalid credentials. Please check your email/username and password.', 401);
  }

  const { token } = await createUserSession({
    user,
    rememberMe: Boolean(rememberMe),
    ipAddress,
    userAgent,
  });

  await recordLoginAttempt({
    userId: user.id,
    identifier: normalized,
    authMethod: 'password',
    status: 'success',
    ipAddress,
    userAgent,
  });

  return {
    user: sanitizeUser(user),
    token,
    rememberMe: Boolean(rememberMe),
  };
};

// 2. Public Registration (Always assigns user role; requires Email OTP verification)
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
  const cleanName = String(fullName || '').trim().replace(/\s+/g, ' ');
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanName || cleanName.length < 2) {
    throw new AppError('Please enter your full name.', 400);
  }
  if (!/^[a-zA-Z0-9_]{4,30}$/.test(cleanUsername)) {
    throw new AppError('Username must be 4–30 characters using letters, numbers, or underscores.', 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please enter a valid email address.', 400);
  }
  if (!password || password.length < 15) {
    throw new AppError('Password must be at least 15 characters long.', 400);
  }
  if (password !== confirmPassword) {
    throw new AppError('Passwords do not match.', 400);
  }
  if (!termsAccepted) {
    throw new AppError('You must agree to the Terms and Privacy Policy.', 400);
  }

  const normalizedMobile = normalizeMobileNumber(countryCode, mobile);

  // Clean up expired pending registrations
  await pool.query('DELETE FROM pending_registrations WHERE expires_at < NOW()');

  const [existingUsers] = await pool.query(
    `SELECT id, email, username, mobile
     FROM users
     WHERE LOWER(email) = ? OR LOWER(username) = ? OR mobile = ?
     LIMIT 1`,
    [cleanEmail, cleanUsername, normalizedMobile]
  );

  if (existingUsers.length) {
    const match = existingUsers[0];
    if (match.email?.toLowerCase() === cleanEmail) {
      throw new AppError('An account with this email address already exists.', 409);
    }
    if (match.username?.toLowerCase() === cleanUsername) {
      throw new AppError('This username is already taken. Please choose another.', 409);
    }
    throw new AppError('An account with this mobile number already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  // Replace any older pending registration for this email
  await pool.query('DELETE FROM pending_registrations WHERE LOWER(email) = ?', [cleanEmail]);

  const [pendingRes] = await pool.query(
    `INSERT INTO pending_registrations (full_name, username, email, mobile, password_hash, terms_accepted_at, expires_at)
     VALUES (?, ?, ?, ?, ?, NOW(), ?)`,
    [cleanName, cleanUsername, cleanEmail, normalizedMobile, passwordHash, expiresAt]
  );

  const challenge = await otpService.createOtpChallenge({
    email: cleanEmail,
    purpose: 'registration',
    pendingRegistrationId: pendingRes.insertId,
  });

  await emailService.sendRegistrationOTPEmail({
    toEmail: cleanEmail,
    toName: cleanName,
    otpCode: challenge.otp,
  });

  return {
    challengeId: challenge.challengeId,
    email: cleanEmail,
    maskedEmail: challenge.maskedEmail,
    resendAvailableAt: challenge.resendAvailableAt,
    resendSeconds: challenge.resendSeconds,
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
  const otpRecord = await otpService.verifyAndConsumeOtp({
    challengeId,
    email: cleanEmail,
    purpose: 'registration',
    otp,
  });

  const connection = await pool.getConnection();
  let createdUser;
  let sessionResult;

  try {
    await connection.beginTransaction();

    const [pendingRows] = await connection.query(
      'SELECT * FROM pending_registrations WHERE id = ? AND expires_at >= NOW() LIMIT 1',
      [otpRecord.pending_registration_id]
    );

    const pending = pendingRows[0];
    if (!pending) {
      throw new AppError('Registration session expired. Please submit your details again.', 400);
    }

    const [dupCheck] = await connection.query(
      'SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1',
      [pending.email.toLowerCase(), pending.username.toLowerCase()]
    );
    if (dupCheck.length) {
      throw new AppError('An account with these details already exists.', 409);
    }

    const [firstName, ...rest] = pending.full_name.split(/\s+/);
    const lastName = rest.join(' ') || null;

    const [insertRes] = await connection.query(
      `INSERT INTO users
         (full_name, first_name, last_name, username, email, mobile, phone, password_hash,
          role, status, is_verified, is_active, email_verified_at, mobile_verified_at, terms_accepted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'user', 'active', 1, 1, NOW(), NULL, ?)`,
      [
        pending.full_name,
        firstName,
        lastName,
        pending.username,
        pending.email,
        pending.mobile,
        pending.mobile,
        pending.password_hash,
        pending.terms_accepted_at,
      ]
    );

    const [userRows] = await connection.query('SELECT * FROM users WHERE id = ? LIMIT 1', [
      insertRes.insertId,
    ]);
    createdUser = userRows[0];

    sessionResult = await createUserSession({
      user: createdUser,
      rememberMe: false,
      ipAddress,
      userAgent,
      connection,
    });

    await connection.query('DELETE FROM pending_registrations WHERE id = ?', [pending.id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  await emailService
    .sendWelcomeEmail({ toEmail: createdUser.email, toName: createdUser.first_name })
    .catch(() => {});

  return {
    user: sanitizeUser(createdUser),
    token: sessionResult.token,
  };
};

// 3. User Email OTP Login (Anti-enumeration + Standard users only)
export const sendUserLoginOtp = async ({ email }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please enter a valid email address.', 400);
  }

  await otpService.checkResendCooldown({ email: cleanEmail, purpose: 'login' });

  const [rows] = await pool.query(
    'SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1',
    [cleanEmail]
  );
  const user = rows[0];

  const isEligibleUser =
    user &&
    isAccountActive(user) &&
    normalizeRole(user.role) === 'user' &&
    Boolean(user.email_verified_at || user.is_verified);

  if (isEligibleUser) {
    const challenge = await otpService.createOtpChallenge({
      email: cleanEmail,
      purpose: 'login',
      userId: user.id,
    });

    await emailService.sendLoginOTPEmail({
      toEmail: cleanEmail,
      toName: user.first_name || user.full_name,
      otpCode: challenge.otp,
    });

    return {
      challengeId: challenge.challengeId,
      email: cleanEmail,
      maskedEmail: challenge.maskedEmail,
      resendAvailableAt: challenge.resendAvailableAt,
      resendSeconds: challenge.resendSeconds,
    };
  }

  // Generic anti-enumeration response for non-existent, unverified, or privileged accounts
  return {
    challengeId: crypto.randomUUID(),
    email: cleanEmail,
    maskedEmail: otpService.maskEmail(cleanEmail),
    resendAvailableAt: new Date(Date.now() + 60 * 1000).toISOString(),
    resendSeconds: 60,
  };
};

export const verifyUserLoginOtp = async ({
  challengeId,
  email,
  otp,
  ipAddress = null,
  userAgent = null,
}) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const otpRecord = await otpService.verifyAndConsumeOtp({
    challengeId,
    email: cleanEmail,
    purpose: 'login',
    otp,
  });

  const [rows] = await pool.query(
    'SELECT * FROM users WHERE id = ? LIMIT 1',
    [otpRecord.user_id]
  );
  const user = rows[0];

  if (!user || !isAccountActive(user) || normalizeRole(user.role) !== 'user') {
    throw new AppError('This account is not eligible for Email OTP login.', 403);
  }

  const { token } = await createUserSession({
    user,
    rememberMe: false,
    ipAddress,
    userAgent,
  });

  await recordLoginAttempt({
    userId: user.id,
    identifier: cleanEmail,
    authMethod: 'email_otp',
    status: 'success',
    ipAddress,
    userAgent,
  });

  return {
    user: sanitizeUser(user),
    token,
  };
};

export const resendPurposeOtp = async ({ email, purpose }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!['login', 'registration', 'forgot_password'].includes(purpose)) {
    throw new AppError('Invalid OTP purpose.', 400);
  }

  await otpService.checkResendCooldown({ email: cleanEmail, purpose });

  if (purpose === 'login') {
    return sendUserLoginOtp({ email: cleanEmail });
  }

  if (purpose === 'registration') {
    const [pendingRows] = await pool.query(
      'SELECT * FROM pending_registrations WHERE LOWER(email) = ? AND expires_at >= NOW() ORDER BY id DESC LIMIT 1',
      [cleanEmail]
    );
    const pending = pendingRows[0];
    if (!pending) {
      throw new AppError('Registration session expired. Please submit your details again.', 400);
    }
    const challenge = await otpService.createOtpChallenge({
      email: cleanEmail,
      purpose: 'registration',
      pendingRegistrationId: pending.id,
    });
    await emailService.sendRegistrationOTPEmail({
      toEmail: cleanEmail,
      toName: pending.full_name,
      otpCode: challenge.otp,
    });
    return {
      challengeId: challenge.challengeId,
      email: cleanEmail,
      maskedEmail: challenge.maskedEmail,
      resendAvailableAt: challenge.resendAvailableAt,
      resendSeconds: challenge.resendSeconds,
    };
  }

  return initiateForgotPassword({ email: cleanEmail });
};

// 4. Google OAuth (Standard users only, explicit auth_identities subject check)
const verifyGoogleIdToken = async (idToken) => {
  if (!googleClient || !process.env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google OAuth is not configured on the server.', 503);
  }
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (
    !payload ||
    !payload.sub ||
    !payload.email ||
    !payload.email_verified ||
    !VALID_GOOGLE_ISSUERS.has(payload.iss)
  ) {
    throw new AppError('Unable to verify Google identity.', 401);
  }
  return payload;
};

export const authenticateWithGoogle = async ({
  idToken,
  ipAddress = null,
  userAgent = null,
}) => {
  const payload = await verifyGoogleIdToken(idToken);
  const email = payload.email.toLowerCase();

  // Check explicit Google identity link
  const [identityRows] = await pool.query(
    `SELECT u.*
     FROM auth_identities ai
     INNER JOIN users u ON ai.user_id = u.id
     WHERE ai.provider = 'google' AND ai.provider_subject = ?
     LIMIT 1`,
    [payload.sub]
  );

  let user = identityRows[0];

  // Backward compatibility: check legacy google_id column if auth_identities hasn't been backfilled
  if (!user) {
    const [legacyRows] = await pool.query(
      'SELECT * FROM users WHERE google_id = ? LIMIT 1',
      [payload.sub]
    );
    if (legacyRows[0]) {
      user = legacyRows[0];
      await pool.query(
        'INSERT IGNORE INTO auth_identities (user_id, provider, provider_subject, email) VALUES (?, ?, ?, ?)',
        [user.id, 'google', payload.sub, email]
      );
    }
  }

  if (user) {
    if (!isAccountActive(user)) {
      throw new AppError('Your account is inactive or blocked. Please contact support.', 403);
    }
    if (normalizeRole(user.role) !== 'user') {
      throw new AppError('Privileged accounts must sign in with email/username and password.', 403);
    }

    const { token } = await createUserSession({
      user,
      rememberMe: false,
      ipAddress,
      userAgent,
    });

    await recordLoginAttempt({
      userId: user.id,
      identifier: email,
      authMethod: 'google',
      status: 'success',
      ipAddress,
      userAgent,
    });

    return {
      needsProfileCompletion: false,
      user: sanitizeUser(user),
      token,
    };
  }

  // Do NOT automatically link existing password accounts by email alone
  const [existingEmailRows] = await pool.query(
    'SELECT id, role FROM users WHERE LOWER(email) = ? LIMIT 1',
    [email]
  );
  if (existingEmailRows.length) {
    const existing = existingEmailRows[0];
    if (normalizeRole(existing.role) !== 'user') {
      throw new AppError('Privileged accounts cannot sign in through public Google login.', 403);
    }
    throw new AppError(
      'An account with this email already exists. Please log in with your password or Email OTP.',
      409
    );
  }

  return {
    needsProfileCompletion: true,
    googleProfile: {
      email,
      fullName: payload.name || email.split('@')[0],
      picture: payload.picture || null,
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
  const payload = await verifyGoogleIdToken(idToken);
  const cleanUsername = String(username || '').trim().toLowerCase();
  const email = payload.email.toLowerCase();

  if (!/^[a-zA-Z0-9_]{4,30}$/.test(cleanUsername)) {
    throw new AppError('Username must be 4–30 characters using letters, numbers, or underscores.', 400);
  }
  if (!termsAccepted) {
    throw new AppError('You must agree to the Terms and Privacy Policy.', 400);
  }
  const normalizedMobile = normalizeMobileNumber(countryCode, mobile);

  const [dupRows] = await pool.query(
    'SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? OR mobile = ? LIMIT 1',
    [email, cleanUsername, normalizedMobile]
  );
  if (dupRows.length) {
    throw new AppError('Email, username, or mobile number is already registered.', 409);
  }

  const fullName = payload.name || email.split('@')[0];
  const firstName = payload.given_name || fullName.split(' ')[0];
  const lastName = payload.family_name || null;

  const connection = await pool.getConnection();
  let createdUser;
  let sessionResult;

  try {
    await connection.beginTransaction();

    const [insertRes] = await connection.query(
      `INSERT INTO users
         (full_name, first_name, last_name, username, email, mobile, phone, google_id,
          avatar_url, profile_image, role, status, is_verified, is_active, email_verified_at, terms_accepted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', 'active', 1, 1, NOW(), NOW())`,
      [
        fullName,
        firstName,
        lastName,
        cleanUsername,
        email,
        normalizedMobile,
        normalizedMobile,
        payload.sub,
        payload.picture || null,
        payload.picture || null,
      ]
    );

    const [userRows] = await connection.query('SELECT * FROM users WHERE id = ? LIMIT 1', [
      insertRes.insertId,
    ]);
    createdUser = userRows[0];

    await connection.query(
      'INSERT INTO auth_identities (user_id, provider, provider_subject, email) VALUES (?, ?, ?, ?)',
      [createdUser.id, 'google', payload.sub, email]
    );

    sessionResult = await createUserSession({
      user: createdUser,
      rememberMe: false,
      ipAddress,
      userAgent,
      connection,
    });

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  await emailService
    .sendWelcomeEmail({ toEmail: createdUser.email, toName: createdUser.first_name })
    .catch(() => {});

  return {
    user: sanitizeUser(createdUser),
    token: sessionResult.token,
  };
};

// 5. Forgot Password & Reset Password
export const initiateForgotPassword = async ({ email }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please enter a valid email address.', 400);
  }

  await otpService.checkResendCooldown({ email: cleanEmail, purpose: 'forgot_password' });

  const [rows] = await pool.query(
    'SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1',
    [cleanEmail]
  );
  const user = rows[0];

  // Privileged accounts preserve stricter recovery policy (no public self-service reset for super_admin)
  const canSelfRecover =
    user && isAccountActive(user) && normalizeRole(user.role) !== 'super_admin';

  if (canSelfRecover) {
    const challenge = await otpService.createOtpChallenge({
      email: cleanEmail,
      purpose: 'forgot_password',
      userId: user.id,
    });

    await emailService.sendPasswordResetOTPEmail({
      toEmail: cleanEmail,
      toName: user.first_name || user.full_name,
      otpCode: challenge.otp,
    });

    return {
      challengeId: challenge.challengeId,
      email: cleanEmail,
      maskedEmail: challenge.maskedEmail,
      resendAvailableAt: challenge.resendAvailableAt,
      resendSeconds: challenge.resendSeconds,
    };
  }

  return {
    challengeId: crypto.randomUUID(),
    email: cleanEmail,
    maskedEmail: otpService.maskEmail(cleanEmail),
    resendAvailableAt: new Date(Date.now() + 60 * 1000).toISOString(),
    resendSeconds: 60,
  };
};

export const verifyForgotPasswordOtp = async ({ challengeId, email, otp }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const otpRecord = await otpService.verifyAndConsumeOtp({
    challengeId,
    email: cleanEmail,
    purpose: 'forgot_password',
    otp,
  });

  if (!otpRecord.user_id) {
    throw new AppError('Unable to verify password reset request.', 400);
  }

  const rawResetToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await pool.query(
    `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
     VALUES (?, ?, ?)`,
    [tokenHash, otpRecord.user_id, expiresAt]
  );

  return {
    resetToken: rawResetToken,
    email: cleanEmail,
  };
};

export const resetPasswordWithToken = async ({
  resetToken,
  newPassword,
  confirmPassword,
}) => {
  if (!resetToken) {
    throw new AppError('Password reset authorization token is missing.', 400);
  }
  if (!newPassword || newPassword.length < 15) {
    throw new AppError('New password must be at least 15 characters long.', 400);
  }
  if (newPassword !== confirmPassword) {
    throw new AppError('Passwords do not match.', 400);
  }

  const tokenHash = crypto.createHash('sha256').update(String(resetToken)).digest('hex');
  const connection = await pool.getConnection();
  let user;

  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT prt.*, u.email, u.first_name, u.full_name
       FROM password_reset_tokens prt
       INNER JOIN users u ON prt.user_id = u.id
       WHERE prt.token_hash = ? AND prt.used_at IS NULL AND prt.expires_at >= NOW()
       LIMIT 1
       FOR UPDATE`,
      [tokenHash]
    );

    const record = rows[0];
    if (!record) {
      await connection.rollback();
      throw new AppError('Password reset authorization is invalid or expired.', 400);
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await connection.query('UPDATE users SET password_hash = ? WHERE id = ?', [
      passwordHash,
      record.user_id,
    ]);
    await connection.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [
      record.id,
    ]);
    // Revoke all existing sessions
    await connection.query(
      'UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
      [record.user_id]
    );

    user = record;
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  await emailService
    .sendPasswordChangedEmail({
      toEmail: user.email,
      toName: user.first_name || user.full_name,
    })
    .catch(() => {});

  return { message: 'Password updated successfully. Please log in with your new password.' };
};

export const revokeSession = async (sessionId) => {
  if (!sessionId) return;
  await pool.query(
    'UPDATE user_sessions SET revoked_at = NOW() WHERE session_id = ? AND revoked_at IS NULL',
    [sessionId]
  );
};

export default {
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
  sanitizeUser,
};
