"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = require("dotenv");
let configInstance = null;
function createConfig() {
    try {
        (0, dotenv_1.config)();
    }
    catch (error) {
    }
    const config = {
        NODE_ENV: process.env.NODE_ENV || 'development',
        PORT: parseInt(process.env.PORT || '5000', 10),
        MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/srujana-online',
        JWT_SECRET: process.env.JWT_SECRET ||
            'SrujanaOnline_Development_Authentication_Token_Key_2024_With_Mixed_Case_Numbers_987654321_And_Special_Chars_!@#$%^&*()',
        JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
        CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',
        RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
        RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
        AUTH_RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.AUTH_RATE_LIMIT_MAX_REQUESTS || '5', 10),
        AWS: {
            REGION: process.env.AWS_REGION ||
                process.env.AWS_DEFAULT_REGION ||
                'ap-south-1',
            ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || '',
            SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || '',
            S3_BUCKET_NAME: process.env.S3_BUCKET_NAME ||
                'srujanaonline-lyrics-prod-240191057233-1761116721054',
            S3_LYRICS_PREFIX: process.env.S3_LYRICS_PREFIX || 'lyrics/',
        },
    };
    const requiredEnvVars = ['MONGODB_URI', 'JWT_SECRET'];
    const missingEnvVars = requiredEnvVars.filter(envVar => !process.env[envVar]);
    if (missingEnvVars.length > 0 && config.NODE_ENV === 'production') {
        console.error('Missing required environment variables:', missingEnvVars);
        process.exit(1);
    }
    return config;
}
const config = new Proxy({}, {
    get(_target, prop) {
        if (!configInstance) {
            configInstance = createConfig();
        }
        return configInstance[prop];
    },
});
exports.default = config;
//# sourceMappingURL=index.js.map