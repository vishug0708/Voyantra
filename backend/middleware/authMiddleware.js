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

const fetchVerifiedUser = async (userId) => {
  const [rows] = await pool.query(
    `SELECT id, full_name, first_name, last_name, email, avatar_url, phone, role, is_verified, is_active
     FROM users
     WHERE id = ? AND is_active = 1
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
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
    const user = await fetchVerifiedUser(decoded.userId || decoded.id);
    if (!user) {
      return next(new AppError('Account not found or inactive.', 401));
    }

    req.user = user;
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
    const user = await fetchVerifiedUser(decoded.userId || decoded.id);
    req.user = user || null;
    return next();
  } catch {
    req.user = null;
    return next();
  }
};

export default authenticate;
