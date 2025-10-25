interface Config {
    NODE_ENV: string;
    PORT: number;
    MONGODB_URI: string;
    JWT_SECRET: string;
    JWT_EXPIRES_IN: string;
    CORS_ORIGIN: string;
    RATE_LIMIT_WINDOW_MS: number;
    RATE_LIMIT_MAX_REQUESTS: number;
    AUTH_RATE_LIMIT_MAX_REQUESTS: number;
    AWS: {
        REGION: string;
        ACCESS_KEY_ID: string;
        SECRET_ACCESS_KEY: string;
        S3_BUCKET_NAME: string;
        S3_LYRICS_PREFIX: string;
    };
}
declare const buildConfig: Config;
export default buildConfig;
