"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const buildConfig = {
    NODE_ENV: 'build',
    PORT: 5000,
    MONGODB_URI: 'mongodb://localhost:27017/build',
    JWT_SECRET: 'build-time-secret',
    JWT_EXPIRES_IN: '24h',
    CORS_ORIGIN: 'http://localhost:3000',
    RATE_LIMIT_WINDOW_MS: 900000,
    RATE_LIMIT_MAX_REQUESTS: 100,
    AUTH_RATE_LIMIT_MAX_REQUESTS: 5,
    AWS: {
        REGION: 'ap-south-1',
        ACCESS_KEY_ID: '',
        SECRET_ACCESS_KEY: '',
        S3_BUCKET_NAME: 'build-bucket',
        S3_LYRICS_PREFIX: 'lyrics/',
    },
};
exports.default = buildConfig;
//# sourceMappingURL=build.js.map