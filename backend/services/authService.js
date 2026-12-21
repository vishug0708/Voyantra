import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import pool from '../config/database.js';
import { AppError } from '../middleware/errorMiddleware.js';
import { ALLOWED_ROLES } from '../middleware/roleMiddleware.js';

const googleClient = process.env.GOOGLE_CLIENT_ID
  ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
  : null;

const signToken = (user) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('JWT_SECRET is not configured.', 500);
  }
  return jwt.sign(
    { userId: user.id, role: user.role, email: user.email },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

const sanitizeUser = (user) => ({
  id: user.id,
  fullName: user.full_name,
  firstName: user.first_name,
  lastName: user.last_name,
  email: user.email,
  avatarUrl: user.avatar_url,
  phone: user.phone,
  role: user.role,
  isVerified: Boolean(user.is_verified),
});

export const registerUser = async ({ fullName, email, password, role = 'traveller' }) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const safeRole = ALLOWED_ROLES.includes(role) && role !== 'admin' ? role : 'traveller';

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
    normalizedEmail,
  ]);
  if (existing.length) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const trimmedName = String(fullName).trim();
  const [firstName, ...rest] = trimmedName.split(/\s+/);
  const lastName = rest.join(' ') || null;
  const passwordHash = await bcrypt.hash(password, 12);

  const [result] = await pool.query(
    `INSERT INTO users (full_name, first_name, last_name, email, password_hash, role, is_verified, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1)`,
    [trimmedName, firstName, lastName, normalizedEmail, passwordHash, safeRole]
  );

  const [rows] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [result.insertId]);
  const user = rows[0];
  const token = signToken(user);

  return { user: sanitizeUser(user), token };
};

export const loginUser = async ({ email, password }) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const [rows] = await pool.query(
    'SELECT * FROM users WHERE email = ? AND is_active = 1 LIMIT 1',
    [normalizedEmail]
  );

  const user = rows[0];
  if (!user || !user.password_hash) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken(user);
  return { user: sanitizeUser(user), token };
};

export const googleLogin = async ({ idToken, role = 'traveller' }) => {
  if (!googleClient || !process.env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google OAuth is not configured on the server.', 503);
  }

  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.email) {
    throw new AppError('Unable to verify Google account.', 401);
  }

  const email = payload.email.toLowerCase();
  const [existing] = await pool.query(
    'SELECT * FROM users WHERE email = ? AND is_active = 1 LIMIT 1',
    [email]
  );

  let user = existing[0];
  if (!user) {
    const safeRole = ALLOWED_ROLES.includes(role) && role !== 'admin' ? role : 'traveller';
    const fullName = payload.name || email.split('@')[0];
    const firstName = payload.given_name || fullName.split(' ')[0];
    const lastName = payload.family_name || null;

    const [result] = await pool.query(
      `INSERT INTO users (full_name, first_name, last_name, email, google_id, avatar_url, role, is_verified, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`,
      [fullName, firstName, lastName, email, payload.sub, payload.picture || null, safeRole]
    );

    const [created] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [
      result.insertId,
    ]);
    user = created[0];
  } else if (!user.google_id) {
    await pool.query(
      'UPDATE users SET google_id = ?, avatar_url = COALESCE(avatar_url, ?), is_verified = 1 WHERE id = ?',
      [payload.sub, payload.picture || null, user.id]
    );
  }

  const token = signToken(user);
  return { user: sanitizeUser(user), token };
};

export default {
  registerUser,
  loginUser,
  googleLogin,
  sanitizeUser,
};
