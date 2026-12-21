export class AppError extends Error {
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const notFoundHandler = (req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

export const errorHandler = (err, req, res, _next) => {
  const isProd = process.env.NODE_ENV === 'production';
  const statusCode = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);

  // Never expose raw SQL/database errors publicly
  const isDatabaseError = Boolean(err.sqlState || err.errno || err.code?.startsWith('ER_'));
  const message =
    isDatabaseError && isProd
      ? 'A database error occurred. Please try again later.'
      : err.isOperational
        ? err.message
        : isProd
          ? 'Internal server error.'
          : err.message || 'Internal server error.';

  if (!isProd || statusCode >= 500) {
    console.error(`[Error ${statusCode}] ${req.method} ${req.originalUrl}:`, err.message);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(err.details && !isProd ? { details: err.details } : {}),
  });
};

export default { AppError, notFoundHandler, errorHandler };
