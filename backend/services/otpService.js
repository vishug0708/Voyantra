import crypto from 'crypto';
import { EmailOtpVerification } from '../config/database.js';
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

export const generateSixDigitOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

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

  await EmailOtpVerification.updateMany(
    { email: normalizedEmail, purpose, consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );

  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  const resendAvailableAt = new Date(Date.now() + OTP_RESEND_SECONDS * 1000);

  await EmailOtpVerification.create({
    challengeId,
    userId,
    pendingRegistrationId,
    email: normalizedEmail,
    otpDigest,
    purpose,
    expiresAt,
    attempts: 0,
    resendAvailableAt,
  });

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
  const latest = await EmailOtpVerification.findOne({
    email: normalizedEmail,
    purpose,
    consumedAt: null,
  })
    .sort({ createdAt: -1 })
    .lean();

  if (!latest) return;
  const availableAt = new Date(latest.resendAvailableAt).getTime();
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

  const record = await EmailOtpVerification.findOne({
    challengeId,
    email: normalizedEmail,
    purpose,
  });

  if (!record || record.consumedAt) {
    throw new AppError('Invalid or already used verification code.', 400);
  }

  if (new Date(record.expiresAt).getTime() < Date.now()) {
    record.consumedAt = new Date();
    await record.save();
    throw new AppError('Verification code has expired. Please request a new one.', 400);
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    record.consumedAt = new Date();
    await record.save();
    throw new AppError('Maximum verification attempts exceeded. Please request a new OTP.', 429);
  }

  const expectedDigest = computeOtpDigest({
    challengeId,
    email: normalizedEmail,
    purpose,
    otp: cleanOtp,
  });

  if (!safeDigestEqual(record.otpDigest, expectedDigest)) {
    const nextAttempts = record.attempts + 1;
    await EmailOtpVerification.updateOne({ _id: record._id }, { $set: { attempts: nextAttempts } });
    const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
    throw new AppError(
      remaining > 0
        ? `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        : 'Maximum verification attempts exceeded. Please request a new OTP.',
      400
    );
  }

  const consumed = await EmailOtpVerification.findOneAndUpdate(
    { _id: record._id, consumedAt: null },
    { $set: { consumedAt: new Date() }, $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );

  if (!consumed) {
    throw new AppError('Verification code has already been used.', 400);
  }

  return consumed;
};

export default {
  maskEmail,
  generateSixDigitOtp,
  computeOtpDigest,
  createOtpChallenge,
  checkResendCooldown,
  verifyAndConsumeOtp,
};
