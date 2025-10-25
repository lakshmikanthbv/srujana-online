"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const rateLimiter_1 = require("../middleware/rateLimiter");
const router = (0, express_1.Router)();
router.post('/csp-report', rateLimiter_1.apiLimiter, (req, res) => {
    try {
        const report = req.body;
        console.warn('CSP Violation Report:', {
            timestamp: new Date().toISOString(),
            userAgent: req.get('User-Agent'),
            ip: req.ip,
            report: report,
        });
        if (process.env.NODE_ENV === 'production') {
        }
        res.status(204).end();
    }
    catch (error) {
        console.error('Error processing CSP report:', error);
        res.status(204).end();
    }
});
router.get('/headers', rateLimiter_1.apiLimiter, (_req, res) => {
    const securityHeaders = {
        'Strict-Transport-Security': res.getHeader('Strict-Transport-Security'),
        'Content-Security-Policy': res.getHeader('Content-Security-Policy'),
        'X-Content-Type-Options': res.getHeader('X-Content-Type-Options'),
        'X-Frame-Options': res.getHeader('X-Frame-Options'),
        'X-XSS-Protection': res.getHeader('X-XSS-Protection'),
        'Referrer-Policy': res.getHeader('Referrer-Policy'),
        'Permissions-Policy': res.getHeader('Permissions-Policy'),
    };
    res.json({
        success: true,
        data: {
            securityHeaders,
            environment: process.env.NODE_ENV,
            timestamp: new Date().toISOString(),
        },
    });
});
router.get('/ssl-info', rateLimiter_1.apiLimiter, (req, res) => {
    const sslInfo = {
        protocol: req.protocol,
        secure: req.secure,
        encrypted: req.socket.encrypted || false,
        forwardedProto: req.get('X-Forwarded-Proto'),
        host: req.get('Host'),
        userAgent: req.get('User-Agent'),
    };
    res.json({
        success: true,
        data: {
            ssl: sslInfo,
            timestamp: new Date().toISOString(),
        },
    });
});
router.get('/rate-limit-stats', rateLimiter_1.apiLimiter, (_req, res) => {
    try {
        const stats = (0, rateLimiter_1.getRateLimitStats)();
        const config = (0, rateLimiter_1.getRateLimitConfig)();
        res.json({
            success: true,
            data: {
                statistics: stats,
                configuration: config,
                timestamp: new Date().toISOString(),
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.get('/rate-limit-status', rateLimiter_1.apiLimiter, (req, res) => {
    try {
        const status = (0, rateLimiter_1.checkRateLimitStatus)(req);
        res.json({
            success: true,
            data: {
                status,
                timestamp: new Date().toISOString(),
            },
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.post('/clear-penalties', rateLimiter_1.apiLimiter, (req, res) => {
    try {
        const { identifier, reason } = req.body;
        if (!identifier) {
            return res.status(400).json({
                success: false,
                error: 'Identifier is required',
            });
        }
        (0, rateLimiter_1.clearPenalties)(identifier, reason || 'Manual clear via API');
        return res.json({
            success: true,
            message: `Penalties cleared for ${identifier}`,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.post('/manual-block', rateLimiter_1.apiLimiter, (req, res) => {
    try {
        const { identifier, reason } = req.body;
        if (!identifier) {
            return res.status(400).json({
                success: false,
                error: 'Identifier is required',
            });
        }
        (0, rateLimiter_1.manualBlock)(identifier, reason || 'Manual block via API');
        return res.json({
            success: true,
            message: `Manual block applied to ${identifier}`,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
exports.default = router;
//# sourceMappingURL=security.js.map