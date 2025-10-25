"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const config_1 = __importDefault(require("./config"));
const security_1 = require("./config/security");
const errorHandler_1 = require("./middleware/errorHandler");
const rateLimiter_1 = require("./middleware/rateLimiter");
const logger_1 = require("./utils/logger");
const performanceOptimizer_1 = require("./utils/performanceOptimizer");
const app = (0, express_1.default)();
const securityValidation = (0, security_1.validateSecurityConfig)();
if (!securityValidation.isValid) {
    (0, logger_1.logError)('Security configuration validation failed', undefined, {
        errors: securityValidation.errors,
        environment: config_1.default.NODE_ENV,
    });
    process.exit(1);
}
if (securityValidation.warnings.length > 0) {
    (0, logger_1.logWarn)('Security configuration warnings detected', {
        warnings: securityValidation.warnings,
        environment: config_1.default.NODE_ENV,
    });
}
const securityMiddleware = (0, security_1.createSecurityMiddleware)();
app.use(performanceOptimizer_1.performanceMiddleware);
app.use((0, helmet_1.default)(securityMiddleware.helmet));
app.use((req, res, next) => {
    res.setHeader('X-API-Version', '1.0.0');
    res.setHeader('X-Powered-By', 'Srujana Online API');
    if (req.path.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.setHeader('Surrogate-Control', 'no-store');
    }
    if (config_1.default.NODE_ENV === 'production' &&
        req.header('x-forwarded-proto') !== 'https') {
        return res.redirect(301, `https://${req.header('host')}${req.url}`);
    }
    next();
});
app.use((0, cors_1.default)({
    ...securityMiddleware.cors,
    exposedHeaders: [
        'X-RateLimit-Limit',
        'X-RateLimit-Remaining',
        'X-RateLimit-Reset',
    ],
    maxAge: 86400,
    optionsSuccessStatus: 200,
}));
app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ extended: true, limit: '10mb' }));
app.use('/api', rateLimiter_1.apiLimiter);
app.get('/health', (_req, res) => {
    res.json({
        success: true,
        message: 'Server is running',
        timestamp: new Date().toISOString(),
        environment: config_1.default.NODE_ENV,
    });
});
const admin_1 = __importDefault(require("./routes/admin"));
const auth_1 = __importDefault(require("./routes/auth"));
const health_1 = __importDefault(require("./routes/health"));
const lyrics_1 = __importDefault(require("./routes/lyrics"));
const monitoring_1 = __importDefault(require("./routes/monitoring"));
const security_2 = __importDefault(require("./routes/security"));
const songs_1 = __importDefault(require("./routes/songs"));
const users_1 = __importDefault(require("./routes/users"));
app.use('/api/auth', auth_1.default);
app.use('/api/songs', songs_1.default);
app.use('/api/lyrics', lyrics_1.default);
app.use('/api/admin', admin_1.default);
app.use('/api/users', users_1.default);
app.use('/api/health', health_1.default);
app.use('/api/monitoring', monitoring_1.default);
app.use('/api/security', security_2.default);
const songController_1 = require("./controllers/songController");
app.get('/api/search', songController_1.searchSongs);
app.get('/api', (_req, res) => {
    res.json({
        success: true,
        message: 'Srujana Online API',
        version: '1.0.0',
        endpoints: {
            auth: '/api/auth',
            songs: '/api/songs',
            lyrics: '/api/lyrics',
            admin: '/api/admin',
            users: '/api/users',
            health: '/api/health',
            monitoring: '/api/monitoring',
            security: '/api/security',
        },
    });
});
app.use(errorHandler_1.notFoundHandler);
app.use(errorHandler_1.errorHandler);
exports.default = app;
//# sourceMappingURL=app.js.map