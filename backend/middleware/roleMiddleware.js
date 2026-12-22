import { AppError } from './errorMiddleware.js';

export const ALLOWED_ROLES = [
  'super_admin',
  'user',
  'hotel_partner',
  'guide',
  'travel_agency',
];

export const normalizeRole = (role) => {
  if (role === 'admin') return 'super_admin';
  if (role === 'local_guide') return 'guide';
  if (role === 'traveller') return 'user';
  return role;
};

export const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }
  const userRole = normalizeRole(req.user.role);
  const normalizedAllowed = roles.map(normalizeRole);
  if (!normalizedAllowed.includes(userRole) && !roles.includes(req.user.role)) {
    return next(new AppError('You do not have permission to perform this action.', 403));
  }
  return next();
};

export default authorizeRoles;
