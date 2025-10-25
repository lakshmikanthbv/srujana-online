interface Config {
    NODE_ENV: string;
    PORT: number;
    JWT_SECRET: string;
    JWT_EXPIRES_IN: string;
    CORS_ORIGIN: string;
    RATE_LIMIT_WINDOW_MS: number;
    RATE_LIMIT_MAX_REQUESTS: number;
    AUTH_RATE_LIMIT_MAX_REQUESTS: number;
    AWS_REGION: string;
    AWS_ACCESS_KEY_ID: string;
    AWS_SECRET_ACCESS_KEY: string;
    DYNAMODB_ENDPOINT?: string;
    DYNAMODB_TABLE_PREFIX: string;
    AWS: {
        REGION: string;
        ACCESS_KEY_ID: string;
        SECRET_ACCESS_KEY: string;
        S3_BUCKET_NAME: string;
        S3_LYRICS_PREFIX: string;
    };
}
declare const config: Config;
export default config;
