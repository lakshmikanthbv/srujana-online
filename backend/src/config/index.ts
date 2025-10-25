import { config as dotenvConfig } from 'dotenv'

interface Config {
  NODE_ENV: string
  PORT: number
  JWT_SECRET: string
  JWT_EXPIRES_IN: string
  CORS_ORIGIN: string
  RATE_LIMIT_WINDOW_MS: number
  RATE_LIMIT_MAX_REQUESTS: number
  AUTH_RATE_LIMIT_MAX_REQUESTS: number
  AWS_REGION: string
  AWS_ACCESS_KEY_ID: string
  AWS_SECRET_ACCESS_KEY: string
  DYNAMODB_ENDPOINT?: string
  DYNAMODB_TABLE_PREFIX: string
  AWS: {
    REGION: string
    ACCESS_KEY_ID: string
    SECRET_ACCESS_KEY: string
    S3_BUCKET_NAME: string
    S3_LYRICS_PREFIX: string
  }
}

// Runtime configuration with environment variables
let configInstance: Config | null = null

function createConfig(): Config {
  // Load environment variables only when config is actually needed
  try {
    dotenvConfig()
  } catch (error) {
    // Ignore dotenv errors during build
  }

  const config: Config = {
    NODE_ENV: process.env.NODE_ENV || 'development',
    PORT: parseInt(process.env.PORT || '5000', 10),
    JWT_SECRET:
      process.env.JWT_SECRET ||
      'SrujanaOnline_Development_Authentication_Token_Key_2024_With_Mixed_Case_Numbers_987654321_And_Special_Chars_!@#$%^&*()',
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
    CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',
    RATE_LIMIT_WINDOW_MS: parseInt(
      process.env.RATE_LIMIT_WINDOW_MS || '900000',
      10
    ), // 15 minutes
    RATE_LIMIT_MAX_REQUESTS: parseInt(
      process.env.RATE_LIMIT_MAX_REQUESTS || '100',
      10
    ),
    AUTH_RATE_LIMIT_MAX_REQUESTS: parseInt(
      process.env.AUTH_RATE_LIMIT_MAX_REQUESTS || '5',
      10
    ),
    // DynamoDB configuration
    AWS_REGION:
      process.env.AWS_REGION ||
      process.env.AWS_DEFAULT_REGION ||
      'ap-south-1',
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || '',
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || '',
    DYNAMODB_ENDPOINT: process.env.DYNAMODB_ENDPOINT, // For local development
    DYNAMODB_TABLE_PREFIX: process.env.DYNAMODB_TABLE_PREFIX || 'SrujanaOnline',
    AWS: {
      REGION:
        process.env.AWS_REGION ||
        process.env.AWS_DEFAULT_REGION ||
        'ap-south-1',
      ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || '', // Will use AWS CLI credentials if empty
      SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || '', // Will use AWS CLI credentials if empty
      S3_BUCKET_NAME:
        process.env.S3_BUCKET_NAME ||
        'srujanaonline-lyrics-prod-240191057233-1761116721054',
      S3_LYRICS_PREFIX: process.env.S3_LYRICS_PREFIX || 'lyrics/',
    },
  }

  // Validate required environment variables for DynamoDB-only setup
  const requiredEnvVars = ['JWT_SECRET']
  
  // DynamoDB requires AWS credentials or IAM role
  if (config.NODE_ENV === 'development' && !process.env.AWS_ACCESS_KEY_ID) {
    console.warn('⚠️  AWS credentials not set. Ensure AWS CLI is configured or set AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY')
  }

  const missingEnvVars = requiredEnvVars.filter(envVar => !process.env[envVar])

  if (missingEnvVars.length > 0 && config.NODE_ENV === 'production') {
    console.error('Missing required environment variables:', missingEnvVars)
    process.exit(1)
  }

  return config
}

// Lazy loading config
const config = new Proxy({} as Config, {
  get(_target, prop) {
    if (!configInstance) {
      configInstance = createConfig()
    }
    return configInstance[prop as keyof Config]
  },
})

export default config
