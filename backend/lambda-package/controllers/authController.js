"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = exports.register = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const DynamoDBService_1 = require("../services/DynamoDBService");
const DynamoDBUserService_1 = require("../services/DynamoDBUserService");
const jwt_1 = require("../utils/jwt");
exports.register = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { name, email, password } = req.body;
    try {
        const user = await DynamoDBUserService_1.dynamoDBUserService.createUser({
            name,
            email,
            password,
            role: 'student',
        });
        const token = (0, jwt_1.generateToken)({
            id: user._id,
            email: user.email,
            role: user.role,
        });
        const response = {
            success: true,
            data: {
                user: {
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    favorites: user.favorites,
                    createdAt: user.createdAt,
                    updatedAt: user.updatedAt,
                },
                token,
            },
            message: 'User registered successfully',
        };
        res.status(201).json(response);
    }
    catch (error) {
        if (error.message.includes('already exists')) {
            throw new errorHandler_1.AppError('User with this email already exists', 400, 'USER_EXISTS');
        }
        throw new errorHandler_1.AppError(`Registration failed: ${error.message}`, 500, 'REGISTRATION_ERROR');
    }
});
exports.login = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { email, password } = req.body;
    try {
        const user = await DynamoDBUserService_1.dynamoDBUserService.authenticateUser(email, password);
        if (!user) {
            throw new errorHandler_1.AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
        }
        const token = (0, jwt_1.generateToken)({
            id: user._id,
            email: user.email,
            role: user.role,
        });
        const response = {
            success: true,
            data: {
                user: {
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    favorites: user.favorites,
                    createdAt: user.createdAt,
                    updatedAt: user.updatedAt,
                },
                token,
            },
            message: 'Login successful',
        };
        res.status(200).json(response);
    }
    catch (error) {
        if (error instanceof errorHandler_1.AppError) {
            throw error;
        }
        throw new errorHandler_1.AppError('Authentication failed', 401, 'AUTHENTICATION_ERROR');
    }
});
//# sourceMappingURL=authController.js.map