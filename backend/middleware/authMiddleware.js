import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User, UserSession } from '../config/database.js';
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
  if (!userId) return null;

  const activeCondition = {
    $and: [
      { $or: [{ isActive: true }, { is_active: 1 }, { is_active: true }] },
      { $or: [{ status: 'active' }, { status: { $exists: false } }, { status: null }] },
    ],
  };

  const idCondition = /^\d+$/.test(String(userId))
    ? { $or: [{ _id: Number(userId) }, { legacyId: Number(userId) }, { id: Number(userId) }] }
    : mongoose.Types.ObjectId.isValid(String(userId))
      ? { _id: userId }
      : null;

  if (!idCondition) return null;

  const user = await User.findOne({ $and: [idCondition, activeCondition] }).lean();
  if (!user) return null;

  if (sessionId) {
    const activeSession = await UserSession.findOne({
      sessionId,
      userId: { $in: [user._id, String(user._id)] },
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select('_id')
      .lean();
    if (!activeSession) return null;
  }

  return {
    ...user,
    id: String(user._id),
    canonicalId: user._id,
  };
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
