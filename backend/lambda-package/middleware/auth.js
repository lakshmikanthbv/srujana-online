"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionalAuth = exports.requireStudent = exports.requireAdmin = exports.authorize = exports.authenticate = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const DynamoDBService_1 = require("../services/DynamoDBService");
const DynamoDBUserService_1 = require("../services/DynamoDBUserService");
const jwt_1 = require("../utils/jwt");
exports.authenticate = (0, errorHandler_1.asyncHandler)(async (req, _res, next) => {
    const token = (0, jwt_1.extractTokenFromHeader)(req.headers.authorization);
    if (!token) {
        throw new errorHandler_1.AppError('Access token is required', 401, 'TOKEN_REQUIRED');
    }
    try {
        const decoded = (0, jwt_1.verifyToken)(token);
        await (0, DynamoDBService_1.connectDynamoDB)();
        const user = await DynamoDBUserService_1.dynamoDBUserService.getUser(decoded.id);
        if (!user) {
            throw new errorHandler_1.AppError('User no longer exists', 401, 'USER_NOT_FOUND');
        }
        req.user = {
            id: decoded.id,
            email: decoded.email,
            role: decoded.role,
        };
        next();
    }
    catch (error) {
        if (error instanceof Error) {
            if (error.message === 'TOKEN_EXPIRED') {
                throw new errorHandler_1.AppError('Authentication token has expired', 401, 'TOKEN_EXPIRED');
            }
            else if (error.message === 'INVALID_TOKEN') {
                throw new errorHandler_1.AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
            }
        }
        throw new errorHandler_1.AppError('Authentication failed', 401, 'AUTH_FAILED');
    }
});
const authorize = (...roles) => {
    return (req, _res, next) => {
        if (!req.user) {
            throw new errorHandler_1.AppError('Authentication required', 401, 'AUTH_REQUIRED');
        }
        if (!roles.includes(req.user.role)) {
            throw new errorHandler_1.AppError('Insufficient permissions', 403, 'INSUFFICIENT_PERMISSIONS');
        }
        next();
    };
};
exports.authorize = authorize;
exports.requireAdmin = (0, exports.authorize)('admin');
exports.requireStudent = (0, exports.authorize)('student', 'admin');
exports.optionalAuth = (0, errorHandler_1.asyncHandler)(async (req, _res, next) => {
    const token = (0, jwt_1.extractTokenFromHeader)(req.headers.authorization);
    if (!token) {
        return next();
    }
    try {
        const decoded = (0, jwt_1.verifyToken)(token);
        await (0, DynamoDBService_1.connectDynamoDB)();
        const user = await DynamoDBUserService_1.dynamoDBUserService.getUser(decoded.id);
        if (user) {
            req.user = {
                id: decoded.id,
                email: decoded.email,
                role: decoded.role,
            };
        }
    }
    catch (error) {
    }
    next();
});
//# sourceMappingURL=auth.js.map