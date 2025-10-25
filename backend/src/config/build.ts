// Build-time configuration that doesn't load environment variables
// This is used only during webpack compilation

interface Config {
  NODE_ENV: string
  PORT: number
  MONGODB_URI: string
  JWT_SECRET: string
  JWT_EXPIRES_IN: string
  CORS_ORIGIN: string
  RATE_LIMIT_WINDOW_MS: number
  RATE_LIMIT_MAX_REQUESTS: number
  AUTH_RATE_LIMIT_MAX_REQUESTS: number
  AWS: {
    REGION: string
    ACCESS_KEY_ID: string
    SECRET_ACCESS_KEY: string
    S3_BUCKET_NAME: string
    S3_LYRICS_PREFIX: string
  }
}

// Build-time mock configuration
const buildConfig: Config = {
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
}

export default buildConfig
