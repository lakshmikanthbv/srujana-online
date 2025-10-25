"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSecurityConfig = getSecurityConfig;
exports.getCSPString = getCSPString;
exports.validateSecurityConfig = validateSecurityConfig;
exports.getSecurityHeaders = getSecurityHeaders;
exports.createSecurityMiddleware = createSecurityMiddleware;
const index_1 = __importDefault(require("./index"));
function isStringArray(value) {
    return Array.isArray(value);
}
function generateCSPDirectives() {
    const isProduction = index_1.default.NODE_ENV === 'production';
    const isDevelopment = index_1.default.NODE_ENV === 'development';
    const baseDirectives = {
        defaultSrc: ["'self'"],
        styleSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://fonts.googleapis.com',
        ],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        mediaSrc: ["'self'", 'https:', 'data:'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        manifestSrc: ["'self'"],
        workerSrc: ["'self'"],
    };
    if (index_1.default.AWS.S3_BUCKET_NAME &&
        index_1.default.AWS.REGION &&
        isStringArray(baseDirectives.imgSrc)) {
        baseDirectives.imgSrc.push(`https://${index_1.default.AWS.S3_BUCKET_NAME}.s3.${index_1.default.AWS.REGION}.amazonaws.com`);
    }
    if (isStringArray(baseDirectives.connectSrc)) {
        baseDirectives.connectSrc.push(`https://*.execute-api.${index_1.default.AWS.REGION}.amazonaws.com`, 'https://*.amazonaws.com');
    }
    if (isDevelopment) {
        if (isStringArray(baseDirectives.connectSrc)) {
            baseDirectives.connectSrc.push('http://localhost:*', 'ws://localhost:*', 'wss://localhost:*');
        }
        if (isStringArray(baseDirectives.scriptSrc)) {
            baseDirectives.scriptSrc.push("'unsafe-eval'");
        }
        if (isStringArray(baseDirectives.styleSrc)) {
            baseDirectives.styleSrc.push("'unsafe-inline'");
        }
    }
    if (isProduction) {
        baseDirectives.upgradeInsecureRequests = [];
        baseDirectives.reportUri = ['/api/security/csp-report'];
        if (isStringArray(baseDirectives.scriptSrc)) {
            baseDirectives.scriptSrc = baseDirectives.scriptSrc.filter((src) => src !== "'unsafe-eval'");
        }
    }
    return baseDirectives;
}
function generateCORSConfig() {
    const isProduction = index_1.default.NODE_ENV === 'production';
    const corsOrigin = index_1.default.CORS_ORIGIN;
    let origin = false;
    if (corsOrigin) {
        if (corsOrigin === '*') {
            origin = !isProduction;
        }
        else {
            origin = corsOrigin
                .split(',')
                .map(o => o.trim())
                .filter(o => o.length > 0);
        }
    }
    return {
        origin,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'HEAD'],
        allowedHeaders: [
            'Content-Type',
            'Authorization',
            'X-Requested-With',
            'Accept',
            'Origin',
            'Cache-Control',
            'X-File-Name',
        ],
    };
}
function generateRateLimitConfig() {
    const isProduction = index_1.default.NODE_ENV === 'production';
    return {
        windowMs: index_1.default.RATE_LIMIT_WINDOW_MS,
        max: isProduction
            ? index_1.default.RATE_LIMIT_MAX_REQUESTS
            : index_1.default.RATE_LIMIT_MAX_REQUESTS * 2,
        skipSuccessfulRequests: true,
    };
}
function getSecurityConfig() {
    return {
        csp: generateCSPDirectives(),
        hsts: {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: index_1.default.NODE_ENV === 'production',
        },
        rateLimit: generateRateLimitConfig(),
        cors: generateCORSConfig(),
    };
}
function getCSPString() {
    const directives = generateCSPDirectives();
    return Object.entries(directives)
        .filter(([_, value]) => value !== null && value !== false)
        .map(([key, value]) => {
        if (Array.isArray(value)) {
            return `${kebabCase(key)} ${value.join(' ')}`;
        }
        else if (value === true ||
            (Array.isArray(value) && value.length === 0)) {
            return kebabCase(key);
        }
        return '';
    })
        .filter(directive => directive.length > 0)
        .join('; ');
}
function validateSecurityConfig() {
    const warnings = [];
    const errors = [];
    const securityConfig = getSecurityConfig();
    if (isStringArray(securityConfig.csp.scriptSrc) &&
        securityConfig.csp.scriptSrc.includes("'unsafe-eval'") &&
        index_1.default.NODE_ENV === 'production') {
        errors.push('unsafe-eval should not be used in production CSP');
    }
    if (isStringArray(securityConfig.csp.styleSrc) &&
        securityConfig.csp.styleSrc.includes("'unsafe-inline'")) {
        warnings.push('unsafe-inline in styleSrc reduces security - consider using nonces');
    }
    if (securityConfig.cors.origin === true) {
        errors.push('Wildcard CORS origin should not be used in production');
    }
    if (typeof securityConfig.cors.origin === 'string' &&
        securityConfig.cors.origin.includes('localhost') &&
        index_1.default.NODE_ENV === 'production') {
        errors.push('localhost CORS origin should not be used in production');
    }
    if (securityConfig.hsts.maxAge < 31536000) {
        warnings.push('HSTS max-age should be at least 1 year (31536000 seconds)');
    }
    if (securityConfig.rateLimit.max > 1000) {
        warnings.push('Rate limit seems very high - consider lowering for better protection');
    }
    return {
        isValid: errors.length === 0,
        warnings,
        errors,
    };
}
function getSecurityHeaders() {
    const config = getSecurityConfig();
    return {
        'Content-Security-Policy': getCSPString(),
        'Strict-Transport-Security': `max-age=${config.hsts.maxAge}${config.hsts.includeSubDomains ? '; includeSubDomains' : ''}${config.hsts.preload ? '; preload' : ''}`,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-XSS-Protection': '1; mode=block',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cross-Origin-Embedder-Policy': 'credentialless',
    };
}
function kebabCase(str) {
    return str.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}
function convertCSPForHelmet(csp) {
    const helmetCSP = {};
    Object.entries(csp).forEach(([key, value]) => {
        if (value === null) {
            return;
        }
        else if (value === true || (Array.isArray(value) && value.length === 0)) {
            helmetCSP[key] = true;
        }
        else if (Array.isArray(value)) {
            helmetCSP[key] = value;
        }
        else {
            helmetCSP[key] = value;
        }
    });
    return helmetCSP;
}
function createSecurityMiddleware() {
    const securityConfig = getSecurityConfig();
    return {
        helmet: {
            contentSecurityPolicy: {
                directives: convertCSPForHelmet(securityConfig.csp),
            },
            hsts: securityConfig.hsts,
            crossOriginEmbedderPolicy: false,
            crossOriginOpenerPolicy: { policy: 'same-origin' },
            crossOriginResourcePolicy: { policy: 'cross-origin' },
            originAgentCluster: true,
            noSniff: true,
            frameguard: { action: 'deny' },
            xssFilter: true,
            referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
        },
        cors: securityConfig.cors,
        rateLimit: securityConfig.rateLimit,
    };
}
//# sourceMappingURL=security.js.map