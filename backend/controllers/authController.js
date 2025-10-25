"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = exports.register = void 0;
const User_1 = require("../models/User");
const jwt_1 = require("../utils/jwt");
const errorHandler_1 = require("../middleware/errorHandler");
exports.register = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { name, email, password } = req.body;
    const existingUser = await User_1.User.findOne({ email });
    if (existingUser) {
        throw new errorHandler_1.AppError('User with this email already exists', 400, 'USER_EXISTS');
    }
    const user = await User_1.User.create({
        name,
        email,
        password,
        role: 'student',
    });
    const token = (0, jwt_1.generateToken)({
        id: user._id.toString(),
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
});
exports.login = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { email, password } = req.body;
    const user = await User_1.User.findOne({ email }).select('+password');
    if (!user) {
        throw new errorHandler_1.AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
        throw new errorHandler_1.AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }
    const token = (0, jwt_1.generateToken)({
        id: user._id.toString(),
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
});
//# sourceMappingURL=authController.js.map