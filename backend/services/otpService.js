import crypto from 'crypto';
import pool from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';

const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES) || 5;
const OTP_RESEND_SECONDS = Number(process.env.OTP_RESEND_SECONDS) || 60;
const MAX_OTP_ATTEMPTS = 5;

const getHmacSecret = () => {
  const secret = process.env.OTP_HMAC_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('OTP_HMAC_SECRET is not configured.', 500);
  }
  return secret;
};

export const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email || '').split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}****@${domain}`;
};

export const generateSixDigitOtp = () => String(crypto.randomInt(100000, 1000000));

export const computeOtpDigest = ({ challengeId, email, purpose, otp }) => {
  const payload = `${challengeId}:${String(email).trim().toLowerCase()}:${purpose}:${otp}`;
  return crypto.createHmac('sha256', getHmacSecret()).update(payload).digest('hex');
};

const safeDigestEqual = (a, b) => {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export const createOtpChallenge = async ({
  email,
  purpose,
  userId = null,
  pendingRegistrationId = null,
  connection = pool,
}) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const challengeId = crypto.randomUUID();
  const otp = generateSixDigitOtp();
  const otpDigest = computeOtpDigest({
    challengeId,
    email: normalizedEmail,
    purpose,
    otp,
  });

  // Invalidate previous active OTPs for the same email and purpose
  await connection.query(
    `UPDATE email_otp_verifications
     SET consumed_at = NOW()
     WHERE email = ? AND purpose = ? AND consumed_at IS NULL`,
    [normalizedEmail, purpose]
  );

  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  const resendAvailableAt = new Date(Date.now() + OTP_RESEND_SECONDS * 1000);

  await connection.query(
    `INSERT INTO email_otp_verifications
       (challenge_id, user_id, pending_registration_id, email, otp_digest, purpose, expires_at, attempts, resend_available_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      challengeId,
      userId,
      pendingRegistrationId,
      normalizedEmail,
      otpDigest,
      purpose,
      expiresAt,
      resendAvailableAt,
    ]
  );

  return {
    challengeId,
    otp,
    maskedEmail: maskEmail(normalizedEmail),
    expiresAt: expiresAt.toISOString(),
    resendAvailableAt: resendAvailableAt.toISOString(),
    resendSeconds: OTP_RESEND_SECONDS,
  };
};

export const checkResendCooldown = async ({ email, purpose }) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const [rows] = await pool.query(
    `SELECT resend_available_at
     FROM email_otp_verifications
     WHERE email = ? AND purpose = ? AND consumed_at IS NULL
     ORDER BY id DESC
     LIMIT 1`,
    [normalizedEmail, purpose]
  );

  if (!rows.length) return;
  const availableAt = new Date(rows[0].resend_available_at).getTime();
  const now = Date.now();
  if (availableAt > now) {
    const remaining = Math.ceil((availableAt - now) / 1000);
    throw new AppError(`Please wait ${remaining} seconds before requesting another OTP.`, 429);
  }
};

export const verifyAndConsumeOtp = async ({
  challengeId,
  email,
  purpose,
  otp,
}) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();

  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new AppError('Please enter a valid 6-digit OTP.', 400);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT *
       FROM email_otp_verifications
       WHERE challenge_id = ? AND email = ? AND purpose = ?
       LIMIT 1
       FOR UPDATE`,
      [challengeId, normalizedEmail, purpose]
    );

    const record = rows[0];
    if (!record || record.consumed_at) {
      await connection.rollback();
      throw new AppError('Invalid or already used verification code.', 400);
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      await connection.query(
        'UPDATE email_otp_verifications SET consumed_at = NOW() WHERE id = ?',
        [record.id]
      );
      await connection.commit();
      throw new AppError('Verification code has expired. Please request a new one.', 400);
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await connection.query(
        'UPDATE email_otp_verifications SET consumed_at = NOW() WHERE id = ?',
        [record.id]
      );
      await connection.commit();
      throw new AppError('Maximum verification attempts exceeded. Please request a new OTP.', 429);
    }

    const expectedDigest = computeOtpDigest({
      challengeId,
      email: normalizedEmail,
      purpose,
      otp: cleanOtp,
    });

    if (!safeDigestEqual(record.otp_digest, expectedDigest)) {
      const nextAttempts = record.attempts + 1;
      await connection.query(
        'UPDATE email_otp_verifications SET attempts = ? WHERE id = ?',
        [nextAttempts, record.id]
      );
      await connection.commit();
      const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
      throw new AppError(
        remaining > 0
          ? `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Maximum verification attempts exceeded. Please request a new OTP.',
        400
      );
    }

    // Atomic single-use consumption
    const [consumeRes] = await connection.query(
      `UPDATE email_otp_verifications
       SET consumed_at = NOW(), attempts = attempts + 1
       WHERE id = ? AND consumed_at IS NULL`,
      [record.id]
    );

    if (consumeRes.affectedRows !== 1) {
      await connection.rollback();
      throw new AppError('Verification code has already been used.', 400);
    }

    await connection.commit();
    return record;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // already rolled back or committed
    }
    throw error;
  } finally {
    connection.release();
  }
};

export default {
  maskEmail,
  generateSixDigitOtp,
  computeOtpDigest,
  createOtpChallenge,
  checkResendCooldown,
  verifyAndConsumeOtp,
};
