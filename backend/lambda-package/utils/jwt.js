"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateJWTSecret = exports.getTokenExpiration = exports.isTokenExpired = exports.decodeToken = exports.extractTokenFromHeader = exports.verifyRefreshToken = exports.verifyToken = exports.generateRefreshToken = exports.generateToken = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const config_1 = __importDefault(require("../config"));
const generateToken = (payload) => {
    return jsonwebtoken_1.default.sign(payload, config_1.default.JWT_SECRET, {
        expiresIn: config_1.default.JWT_EXPIRES_IN || '24h',
        issuer: 'srujana-online-api',
        audience: 'srujana-online-users',
        algorithm: 'HS256',
    });
};
exports.generateToken = generateToken;
const generateRefreshToken = (payload) => {
    const refreshSecret = config_1.default.JWT_SECRET + '-refresh';
    return jsonwebtoken_1.default.sign(payload, refreshSecret, {
        expiresIn: '7d',
        issuer: 'srujana-online-api',
        audience: 'srujana-online-refresh',
        algorithm: 'HS256',
    });
};
exports.generateRefreshToken = generateRefreshToken;
const verifyToken = (token) => {
    try {
        const options = {
            issuer: 'srujana-online-api',
            audience: 'srujana-online-users',
            algorithms: ['HS256'],
            clockTolerance: 30,
        };
        const decoded = jsonwebtoken_1.default.verify(token, config_1.default.JWT_SECRET, options);
        return decoded;
    }
    catch (error) {
        if (error instanceof jsonwebtoken_1.default.TokenExpiredError) {
            throw new Error('TOKEN_EXPIRED');
        }
        else if (error instanceof jsonwebtoken_1.default.JsonWebTokenError) {
            throw new Error('INVALID_TOKEN');
        }
        else if (error instanceof jsonwebtoken_1.default.NotBeforeError) {
            throw new Error('TOKEN_NOT_ACTIVE');
        }
        else {
            throw new Error('TOKEN_VERIFICATION_FAILED');
        }
    }
};
exports.verifyToken = verifyToken;
const verifyRefreshToken = (token) => {
    try {
        const refreshSecret = config_1.default.JWT_SECRET + '-refresh';
        const options = {
            issuer: 'srujana-online-api',
            audience: 'srujana-online-refresh',
            algorithms: ['HS256'],
            clockTolerance: 30,
        };
        const decoded = jsonwebtoken_1.default.verify(token, refreshSecret, options);
        return decoded;
    }
    catch (error) {
        if (error instanceof jsonwebtoken_1.default.TokenExpiredError) {
            throw new Error('REFRESH_TOKEN_EXPIRED');
        }
        else if (error instanceof jsonwebtoken_1.default.JsonWebTokenError) {
            throw new Error('INVALID_REFRESH_TOKEN');
        }
        else {
            throw new Error('REFRESH_TOKEN_VERIFICATION_FAILED');
        }
    }
};
exports.verifyRefreshToken = verifyRefreshToken;
const extractTokenFromHeader = (authHeader) => {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }
    const token = authHeader.substring(7);
    if (!token || token.length < 10) {
        return null;
    }
    const parts = token.split('.');
    if (parts.length !== 3) {
        return null;
    }
    return token;
};
exports.extractTokenFromHeader = extractTokenFromHeader;
const decodeToken = (token) => {
    try {
        return jsonwebtoken_1.default.decode(token, { complete: true });
    }
    catch (error) {
        return null;
    }
};
exports.decodeToken = decodeToken;
const isTokenExpired = (token) => {
    try {
        const decoded = jsonwebtoken_1.default.decode(token);
        if (!decoded || !decoded.exp) {
            return true;
        }
        const currentTime = Math.floor(Date.now() / 1000);
        return decoded.exp < currentTime;
    }
    catch (error) {
        return true;
    }
};
exports.isTokenExpired = isTokenExpired;
const getTokenExpiration = (token) => {
    try {
        const decoded = jsonwebtoken_1.default.decode(token);
        if (!decoded || !decoded.exp) {
            return null;
        }
        return new Date(decoded.exp * 1000);
    }
    catch (error) {
        return null;
    }
};
exports.getTokenExpiration = getTokenExpiration;
const validateJWTSecret = () => {
    const warnings = [];
    const errors = [];
    const secret = config_1.default.JWT_SECRET;
    if (!secret) {
        errors.push('JWT secret is not configured');
        return { isValid: false, warnings, errors };
    }
    if (secret.length < 32) {
        errors.push('JWT secret should be at least 32 characters long');
    }
    else if (secret.length < 64) {
        warnings.push('JWT secret should be at least 64 characters for better security');
    }
    const hasUppercase = /[A-Z]/.test(secret);
    const hasLowercase = /[a-z]/.test(secret);
    const hasNumbers = /[0-9]/.test(secret);
    const hasSpecialChars = /[^A-Za-z0-9]/.test(secret);
    if (!hasUppercase || !hasLowercase || !hasNumbers) {
        warnings.push('JWT secret should contain uppercase, lowercase, and numbers');
    }
    if (!hasSpecialChars) {
        warnings.push('JWT secret should contain special characters for better security');
    }
    const weakSecrets = [
        'secret',
        'your-secret-key',
        'change-this',
        'jwt-secret',
        'default-secret',
        'fallback-secret',
    ];
    if (weakSecrets.some(weak => secret.toLowerCase().includes(weak))) {
        errors.push('JWT secret appears to be a default or weak value');
    }
    return {
        isValid: errors.length === 0,
        warnings,
        errors,
    };
};
exports.validateJWTSecret = validateJWTSecret;
//# sourceMappingURL=jwt.js.map