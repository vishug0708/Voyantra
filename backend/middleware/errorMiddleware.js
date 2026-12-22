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

  const isMissingTable = err.code === 'ER_NO_SUCH_TABLE';
  const isDbConnectionError =
    err.code === 'ECONNREFUSED' ||
    err.code === 'ETIMEDOUT' ||
    err.code === 'ENOTFOUND' ||
    err.code === 'PROTOCOL_CONNECTION_LOST';
  const isDatabaseError = Boolean(err.sqlState || err.errno || err.code?.startsWith('ER_'));

  const statusCode =
    err.statusCode ||
    (isMissingTable || isDbConnectionError ? 503 : err.name === 'ValidationError' ? 400 : 500);

  let message;
  if (isMissingTable) {
    message = 'Database schema is not initialized. Please run voyantra_master.sql.';
  } else if (isDbConnectionError) {
    message = 'Database connection unavailable. Please try again shortly.';
  } else if (isDatabaseError && isProd) {
    message = 'A database error occurred. Please try again later.';
  } else if (err.isOperational) {
    message = err.message;
  } else {
    message = isProd ? 'Internal server error.' : err.message || 'Internal server error.';
  }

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
