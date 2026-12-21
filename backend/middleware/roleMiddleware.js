import { AppError } from './errorMiddleware.js';

export const ALLOWED_ROLES = [
  'traveller',
  'hotel_partner',
  'travel_agency',
  'local_guide',
  'admin',
];

export const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }
  if (!roles.includes(req.user.role)) {
    return next(new AppError('You do not have permission to perform this action.', 403));
  }
  return next();
};

export default authorizeRoles;
