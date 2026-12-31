// ============================================================
// LSC ExamHub - Central Error Handler Middleware
// ============================================================

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || err.status || 500;
  let code = err.code || 'SERVER_ERROR';
  let message = err.message || 'Internal server error occurred.';

  if (err.name === 'MulterError' && !err.statusCode && !err.status) {
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  } else if (err.code === 'P2002' && statusCode === 500) {
    statusCode = 409;
    code = 'UNIQUE_CONSTRAINT_CONFLICT';
    message = 'A record with this unique identifier already exists.';
  } else if (err.code === 'P2025' && statusCode === 500) {
    statusCode = 404;
    code = 'RECORD_NOT_FOUND';
    message = 'Requested record was not found.';
  } else if (err.code === 'P2024' && statusCode === 500) {
    statusCode = 503;
    code = 'DB_POOL_BUSY';
    message = 'Database connection pool busy under peak load. Please retry.';
  }

  const errors = err.errors || [];

  if (process.env.NODE_ENV === 'development') {
    console.error('❌ Error caught by handler:', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    code,
    errors: errors.length > 0 ? errors : [message],
    ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
}

function notFoundHandler(req, res, next) {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
    errors: ['Resource does not exist.'],
  });
}

module.exports = {
  errorHandler,
  notFoundHandler,
};
