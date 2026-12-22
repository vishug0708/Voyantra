import jwt from 'jsonwebtoken';
import pool from '../config/database.js';
import { AppError } from './errorMiddleware.js';

const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies?.voyantra_token) {
    return req.cookies.voyantra_token;
  }
  return null;
};

const fetchVerifiedUser = async (userId, sessionId = null) => {
  const [rows] = await pool.query(
    `SELECT id, full_name, first_name, last_name, username, email, mobile,
            avatar_url, profile_image, phone, role, status,
            is_verified, is_active, email_verified_at, mobile_verified_at
     FROM users
     WHERE id = ? AND is_active = 1 AND COALESCE(status, 'active') = 'active'
     LIMIT 1`,
    [userId]
  );

  const user = rows[0];
  if (!user) return null;

  if (sessionId) {
    const [sessionRows] = await pool.query(
      `SELECT id FROM user_sessions
       WHERE session_id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > NOW()
       LIMIT 1`,
      [sessionId, userId]
    );
    if (!sessionRows.length) return null;
  }

  return user;
};

export const authenticate = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return next(new AppError('Authentication service is misconfigured.', 500));
    }

    const decoded = jwt.verify(token, secret);
    const user = await fetchVerifiedUser(decoded.userId || decoded.id, decoded.sessionId || null);
    if (!user) {
      return next(new AppError('Session expired or account inactive. Please log in again.', 401));
    }

    req.user = user;
    req.sessionId = decoded.sessionId || null;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid or expired session. Please log in again.', 401));
    }
    return next(error);
  }
};

export const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token || !process.env.JWT_SECRET) {
      req.user = null;
      return next();
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await fetchVerifiedUser(decoded.userId || decoded.id, decoded.sessionId || null);
    req.user = user || null;
    return next();
  } catch {
    req.user = null;
    return next();
  }
};

export default authenticate;
