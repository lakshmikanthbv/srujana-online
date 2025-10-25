"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBAsyncHandler = exports.handleDynamoDBOperation = exports.handleDynamoDBErrors = void 0;
const DynamoDBErrorHandler_1 = require("../services/DynamoDBErrorHandler");
const handleDynamoDBErrors = (error, _req, res, next) => {
    if (error instanceof DynamoDBErrorHandler_1.DynamoDBUserError) {
        const statusCode = getStatusCodeFromErrorCode(error.code);
        res.status(statusCode).json({
            success: false,
            error: {
                message: error.message,
                code: error.code,
                severity: error.severity,
                userAction: error.userAction,
                recoverable: error.recoverable,
                timestamp: new Date().toISOString()
            },
            ...(process.env.NODE_ENV === 'development' && {
                technicalDetails: error.technicalDetails,
                originalError: error.originalError.message
            })
        });
        return;
    }
    next(error);
};
exports.handleDynamoDBErrors = handleDynamoDBErrors;
function getStatusCodeFromErrorCode(errorCode) {
    switch (errorCode) {
        case 'RESOURCE_NOT_FOUND':
            return 404;
        case 'CONFLICT':
            return 409;
        case 'VALIDATION_ERROR':
            return 400;
        case 'RATE_LIMIT':
        case 'THROTTLED':
        case 'REQUEST_LIMIT':
            return 429;
        case 'SIZE_LIMIT':
            return 413;
        case 'NETWORK_ERROR':
            return 503;
        case 'SERVICE_UNAVAILABLE':
            return 503;
        case 'INTERNAL_ERROR':
        case 'CRITICAL':
            return 500;
        case 'UNKNOWN_ERROR':
        default:
            return 500;
    }
}
const handleDynamoDBOperation = (operation) => {
    return async (...args) => {
        try {
            return await operation(...args);
        }
        catch (error) {
            if (error instanceof DynamoDBErrorHandler_1.DynamoDBUserError) {
                throw error;
            }
            throw new DynamoDBErrorHandler_1.DynamoDBUserError('An unexpected error occurred. Please try again.', 'UNKNOWN_ERROR', 'medium', error, 'Please try again or contact support if the problem persists.');
        }
    };
};
exports.handleDynamoDBOperation = handleDynamoDBOperation;
const dynamoDBAsyncHandler = (fn) => {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch((error) => {
            if (error instanceof DynamoDBErrorHandler_1.DynamoDBUserError) {
                (0, exports.handleDynamoDBErrors)(error, req, res, next);
            }
            else {
                next(error);
            }
        });
    };
};
exports.dynamoDBAsyncHandler = dynamoDBAsyncHandler;
exports.default = exports.handleDynamoDBErrors;
//# sourceMappingURL=dynamoErrorHandler.js.map