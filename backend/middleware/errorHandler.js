"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.asyncHandler = exports.notFoundHandler = exports.errorHandler = exports.AppError = void 0;
const errorTracker_1 = require("../utils/errorTracker");
const logger_1 = require("../utils/logger");
class AppError extends Error {
    constructor(message, statusCode, code = 'GENERIC_ERROR') {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
        Error.captureStackTrace(this, this.constructor);
    }
}
exports.AppError = AppError;
const errorHandler = (error, _req, res, _next) => {
    let statusCode = error.statusCode || 500;
    let message = error.message || 'Internal Server Error';
    let code = error.code || 'INTERNAL_ERROR';
    if (error.name === 'ValidationError') {
        statusCode = 400;
        code = 'VALIDATION_ERROR';
        message = 'Invalid input data';
    }
    else if (error.name === 'CastError') {
        statusCode = 400;
        code = 'INVALID_ID';
        message = 'Invalid ID format';
    }
    else if (error.name === 'MongoServerError' &&
        error.code === 11000) {
        statusCode = 400;
        code = 'DUPLICATE_FIELD';
        message = 'Duplicate field value';
    }
    else if (error.name === 'JsonWebTokenError') {
        statusCode = 401;
        code = 'INVALID_TOKEN';
        message = 'Invalid authentication token';
    }
    else if (error.name === 'TokenExpiredError') {
        statusCode = 401;
        code = 'TOKEN_EXPIRED';
        message = 'Authentication token has expired';
    }
    (0, logger_1.logError)('API Error occurred', error, {
        statusCode,
        code,
        endpoint: _req.originalUrl,
        method: _req.method,
        requestId: _req.performance?.requestId,
        userId: _req.user?.id,
        userAgent: _req.get('User-Agent'),
        ip: _req.ip,
    });
    errorTracker_1.errorTracker
        .trackError(error, {
        endpoint: _req.originalUrl,
        method: _req.method,
        statusCode,
        userId: _req.user?.id,
        requestId: _req.performance?.requestId,
        duration: _req.performance?.startTime
            ? Date.now() - _req.performance.startTime
            : undefined,
    })
        .catch(trackingError => {
        (0, logger_1.logError)('Failed to track error', trackingError);
    });
    res.status(statusCode).json({
        success: false,
        error: {
            message,
            code,
            ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
        },
    });
};
exports.errorHandler = errorHandler;
const notFoundHandler = (req, res) => {
    (0, logger_1.logWarn)('Route not found', {
        endpoint: req.originalUrl,
        method: req.method,
        userAgent: req.get('User-Agent'),
        ip: req.ip,
    });
    res.status(404).json({
        success: false,
        error: {
            message: `Route ${req.originalUrl} not found`,
            code: 'NOT_FOUND',
        },
    });
};
exports.notFoundHandler = notFoundHandler;
const asyncHandler = (fn) => {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};
exports.asyncHandler = asyncHandler;
//# sourceMappingURL=errorHandler.js.map