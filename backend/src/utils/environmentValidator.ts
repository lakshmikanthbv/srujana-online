/**
 * Backend environment validation utilities
 */
import config from '../config'

interface ValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
}

/**
 * Validate all required environment variables
 */
export const validateEnvironment = (): ValidationResult => {
  const errors: string[] = []
  const warnings: string[] = []

  // Required environment variables
  const requiredVars = [
    'JWT_SECRET',
    'AWS_REGION',
    'DYNAMODB_TABLE_PREFIX'
  ]

  // Check required variables
  for (const varName of requiredVars) {
    if (!process.env[varName]) {
      errors.push(`${varName} is required but not set`)
    }
  }

  // Validate JWT secret strength
  const jwtSecret = process.env.JWT_SECRET
  if (jwtSecret && jwtSecret.length < 32) {
    warnings.push('JWT_SECRET should be at least 32 characters long for security')
  }

  // Check AWS configuration
  if (!process.env.AWS_ACCESS_KEY_ID && !process.env.AWS_PROFILE) {
    warnings.push('Neither AWS_ACCESS_KEY_ID nor AWS_PROFILE is set')
  }

  if (process.env.AWS_ACCESS_KEY_ID && !process.env.AWS_SECRET_ACCESS_KEY) {
    errors.push('AWS_SECRET_ACCESS_KEY is required when AWS_ACCESS_KEY_ID is set')
  }

  // Check S3 configuration
  if (!process.env.S3_BUCKET_NAME) {
    warnings.push('S3_BUCKET_NAME is not set - file uploads will not work')
  }

  // Check DynamoDB configuration for production
  if (config.NODE_ENV === 'production' && !process.env.AWS_REGION) {
    errors.push('AWS_REGION should be set for production DynamoDB')
  }

  // Check JWT secret strength
  if (jwtSecret && jwtSecret.length < 32) {
    warnings.push('JWT_SECRET should be at least 32 characters for production security')
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  }
}

/**
 * Validate DynamoDB table configuration
 */
export const validateDynamoDBConfig = (): ValidationResult => {
  const errors: string[] = []
  const warnings: string[] = []

  const tablePrefix = process.env.DYNAMODB_TABLE_PREFIX
  if (!tablePrefix) {
    errors.push('DYNAMODB_TABLE_PREFIX is required')
  } else if (!/^[a-zA-Z0-9_-]+$/.test(tablePrefix)) {
    errors.push('DYNAMODB_TABLE_PREFIX must contain only alphanumeric characters, hyphens, and underscores')
  }

  const region = process.env.AWS_REGION
  if (!region) {
    errors.push('AWS_REGION is required for DynamoDB')
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  }
}

/**
 * Validate S3 configuration
 */
export const validateS3Config = (): ValidationResult => {
  const errors: string[] = []
  const warnings: string[] = []

  const bucketName = process.env.S3_BUCKET_NAME
  if (!bucketName) {
    warnings.push('S3_BUCKET_NAME is not set - file uploads will be disabled')
  } else if (!/^[a-z0-9.-]+$/.test(bucketName)) {
    errors.push('S3_BUCKET_NAME must be a valid S3 bucket name (lowercase, numbers, dots, hyphens only)')
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  }
}

/**
 * Get environment validation summary
 */
export const getValidationSummary = (): {
  overall: ValidationResult
  environment: ValidationResult
  dynamodb: ValidationResult
  s3: ValidationResult
} => {
  const environment = validateEnvironment()
  const dynamodb = validateDynamoDBConfig()
  const s3 = validateS3Config()

  const overall: ValidationResult = {
    isValid: environment.isValid && dynamodb.isValid && s3.isValid,
    errors: [...environment.errors, ...dynamodb.errors, ...s3.errors],
    warnings: [...environment.warnings, ...dynamodb.warnings, ...s3.warnings]
  }

  return {
    overall,
    environment,
    dynamodb,
    s3
  }
}