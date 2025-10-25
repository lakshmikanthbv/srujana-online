"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRateLimitConfig = exports.clearPenalties = exports.manualBlock = exports.checkRateLimitStatus = exports.resetRateLimitStats = exports.getRateLimitStats = exports.adminLimiter = exports.uploadLimiter = exports.authLimiter = exports.apiLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const config_1 = __importDefault(require("../config"));
const rateLimitStats = {
    totalRequests: 0,
    blockedRequests: 0,
    uniqueIPs: new Set(),
    topOffenders: new Map(),
    lastReset: new Date(),
};
const generateKey = (req) => {
    const userId = req.user?.id;
    return userId ? `user:${userId}` : `ip:${req.ip}`;
};
const trackRateLimit = (req, blocked = false) => {
    rateLimitStats.totalRequests++;
    rateLimitStats.uniqueIPs.add(req.ip || 'unknown');
    if (blocked) {
        rateLimitStats.blockedRequests++;
        const key = generateKey(req);
        const currentCount = rateLimitStats.topOffenders.get(key) || 0;
        rateLimitStats.topOffenders.set(key, currentCount + 1);
        if (rateLimitStats.topOffenders.size > 10) {
            const sortedOffenders = Array.from(rateLimitStats.topOffenders.entries())
                .sort(([, a], [, b]) => b - a)
                .slice(0, 10);
            rateLimitStats.topOffenders = new Map(sortedOffenders);
        }
    }
};
const getProgressivePenalty = (req) => {
    const key = generateKey(req);
    const offenseCount = rateLimitStats.topOffenders.get(key) || 0;
    return Math.min(1 + offenseCount * 0.5, 5);
};
const createRateLimitHandler = (limitType) => {
    return (req, res) => {
        const penalty = getProgressivePenalty(req);
        const baseRetryAfter = limitType === 'auth' ? 900 : 60;
        const retryAfter = Math.round(baseRetryAfter * penalty);
        trackRateLimit(req, true);
        console.warn(`${limitType} rate limit exceeded:`, {
            ip: req.ip,
            path: req.path,
            userAgent: req.get('User-Agent'),
            penalty: `${penalty}x`,
            retryAfter: `${retryAfter}s`,
            totalBlocked: rateLimitStats.blockedRequests,
        });
        res.status(429).json({
            success: false,
            error: {
                message: `Too many ${limitType} requests, please try again later`,
                code: `${limitType.toUpperCase()}_RATE_LIMIT_EXCEEDED`,
                retryAfter,
                penalty: penalty > 1
                    ? `Increased penalty due to repeated violations (${penalty}x)`
                    : undefined,
            },
        });
    };
};
exports.apiLimiter = (0, express_rate_limit_1.default)({
    windowMs: config_1.default.RATE_LIMIT_WINDOW_MS,
    max: config_1.default.RATE_LIMIT_MAX_REQUESTS,
    keyGenerator: generateKey,
    message: {
        success: false,
        error: {
            message: 'Too many requests from this IP, please try again later',
            code: 'RATE_LIMIT_EXCEEDED',
        },
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler('api'),
});
exports.authLimiter = (0, express_rate_limit_1.default)({
    windowMs: config_1.default.RATE_LIMIT_WINDOW_MS,
    max: config_1.default.AUTH_RATE_LIMIT_MAX_REQUESTS,
    keyGenerator: (req) => `auth:${req.ip}`,
    message: {
        success: false,
        error: {
            message: 'Too many authentication attempts, please try again later',
            code: 'AUTH_RATE_LIMIT_EXCEEDED',
        },
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: createRateLimitHandler('auth'),
});
exports.uploadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 60 * 1000,
    max: 10,
    keyGenerator: generateKey,
    message: {
        success: false,
        error: {
            message: 'Too many file uploads, please try again later',
            code: 'UPLOAD_RATE_LIMIT_EXCEEDED',
        },
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler('upload'),
});
exports.adminLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000,
    max: 30,
    keyGenerator: generateKey,
    message: {
        success: false,
        error: {
            message: 'Too many admin actions, please slow down',
            code: 'ADMIN_RATE_LIMIT_EXCEEDED',
        },
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: createRateLimitHandler('admin'),
});
const getRateLimitStats = () => {
    const uptime = Date.now() - rateLimitStats.lastReset.getTime();
    const requestsPerMinute = rateLimitStats.totalRequests / (uptime / 60000);
    const blockRate = rateLimitStats.totalRequests > 0
        ? ((rateLimitStats.blockedRequests / rateLimitStats.totalRequests) *
            100).toFixed(2)
        : '0.00';
    return {
        totalRequests: rateLimitStats.totalRequests,
        blockedRequests: rateLimitStats.blockedRequests,
        uniqueIPs: rateLimitStats.uniqueIPs.size,
        blockRate: `${blockRate}%`,
        requestsPerMinute: Math.round(requestsPerMinute * 100) / 100,
        topOffenders: Array.from(rateLimitStats.topOffenders.entries())
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([key, count]) => ({ identifier: key, violations: count })),
        uptime: Math.round(uptime / 1000),
        lastReset: rateLimitStats.lastReset,
    };
};
exports.getRateLimitStats = getRateLimitStats;
const resetRateLimitStats = () => {
    rateLimitStats.totalRequests = 0;
    rateLimitStats.blockedRequests = 0;
    rateLimitStats.uniqueIPs.clear();
    rateLimitStats.topOffenders.clear();
    rateLimitStats.lastReset = new Date();
    console.log('📊 Rate limiting statistics reset');
};
exports.resetRateLimitStats = resetRateLimitStats;
const checkRateLimitStatus = (req) => {
    const key = generateKey(req);
    const violations = rateLimitStats.topOffenders.get(key) || 0;
    const penalty = getProgressivePenalty(req);
    return {
        identifier: key,
        violations,
        penalty,
        isPenalized: penalty > 1,
        status: violations === 0 ? 'clean' : violations < 3 ? 'warning' : 'blocked',
    };
};
exports.checkRateLimitStatus = checkRateLimitStatus;
const manualBlock = (identifier, reason = 'Manual block') => {
    rateLimitStats.topOffenders.set(identifier, 10);
    console.warn(`🚫 Manual block applied:`, {
        identifier,
        reason,
        timestamp: new Date().toISOString(),
    });
};
exports.manualBlock = manualBlock;
const clearPenalties = (identifier, reason = 'Manual clear') => {
    rateLimitStats.topOffenders.delete(identifier);
    console.log(`✅ Penalties cleared:`, {
        identifier,
        reason,
        timestamp: new Date().toISOString(),
    });
};
exports.clearPenalties = clearPenalties;
const getRateLimitConfig = () => {
    return {
        api: {
            windowMs: config_1.default.RATE_LIMIT_WINDOW_MS,
            max: config_1.default.RATE_LIMIT_MAX_REQUESTS,
            windowMinutes: config_1.default.RATE_LIMIT_WINDOW_MS / 60000,
        },
        auth: {
            windowMs: config_1.default.RATE_LIMIT_WINDOW_MS,
            max: config_1.default.AUTH_RATE_LIMIT_MAX_REQUESTS,
            windowMinutes: config_1.default.RATE_LIMIT_WINDOW_MS / 60000,
        },
        upload: {
            windowMs: 60 * 60 * 1000,
            max: 10,
            windowMinutes: 60,
        },
        admin: {
            windowMs: 60 * 1000,
            max: 30,
            windowMinutes: 1,
        },
    };
};
exports.getRateLimitConfig = getRateLimitConfig;
//# sourceMappingURL=rateLimiter.js.map