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
  const isMongoNetworkError =
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoTimeoutError';
  const isDbConnectionError =
    isMongoNetworkError ||
    err.code === 'ECONNREFUSED' ||
    err.code === 'ETIMEDOUT' ||
    err.code === 'ENOTFOUND' ||
    err.code === 'PROTOCOL_CONNECTION_LOST';
  const isDuplicateKey = err.code === 11000 || err.code === 'ER_DUP_ENTRY';
  const isCastError = err.name === 'CastError';
  const isDatabaseError = Boolean(
    err.sqlState || err.errno || err.code?.startsWith?.('ER_') || err.name?.startsWith?.('Mongo')
  );

  const statusCode =
    err.statusCode ||
    (isMissingTable || isDbConnectionError
      ? 503
      : isDuplicateKey
        ? 409
        : isCastError || err.name === 'ValidationError'
          ? 400
          : 500);

  let message;
  if (isMissingTable) {
    message = 'Database schema is not initialized.';
  } else if (isDbConnectionError) {
    message = 'Database connection unavailable. Please try again shortly.';
  } else if (isDuplicateKey) {
    const dupField = err.keyPattern ? Object.keys(err.keyPattern)[0] : 'record';
    message = `An entry with this ${dupField} already exists.`;
  } else if (isCastError) {
    message = 'Invalid identifier format.';
  } else if (err.name === 'ValidationError') {
    console.error(`[ValidationError] ${req.method} ${req.originalUrl}:`, err.message);
    message = isProd
      ? 'Please check the submitted details and try again.'
      : Object.values(err.errors || {})
          .map((e) => e.message)
          .join(' ') || 'Validation failed.';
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
