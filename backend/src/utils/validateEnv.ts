#!/usr/bin/env ts-node

/**
 * Environment Variables Validation Utility
 * Validates all required environment variables for the backend
 */

import * as dotenv from 'dotenv'
import { existsSync } from 'fs'
import { join } from 'path'

// Load environment variables only when not building
if (process.env.NODE_ENV !== 'build' && !process.env.TS_NODE_COMPILER_OPTIONS) {
  try {
    dotenv.config()
  } catch (error) {
    // Ignore dotenv errors during build
  }
}

interface ValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
  summary: string
}

interface EnvVariable {
  name: string
  required: boolean
  description: string
  defaultValue?: string
  validator?: (value: string) => boolean
}

const REQUIRED_ENV_VARS: EnvVariable[] = [
  {
    name: 'NODE_ENV',
    required: true,
    description: 'Application environment',
    defaultValue: 'development',
    validator: value =>
      ['development', 'staging', 'production', 'test'].includes(value),
  },
  {
    name: 'PORT',
    required: false,
    description: 'Server port',
    defaultValue: '5000',
    validator: value => !isNaN(parseInt(value)) && parseInt(value) > 0,
  },
  {
    name: 'DYNAMODB_TABLE_PREFIX',
    required: true,
    description: 'DynamoDB table prefix for organizing tables',
    validator: value => /^[a-zA-Z][a-zA-Z0-9-_]*$/.test(value) && value.length >= 3,
  },
  {
    name: 'JWT_SECRET',
    required: true,
    description: 'JWT signing secret',
    validator: value => value.length >= 32,
  },
  {
    name: 'JWT_EXPIRES_IN',
    required: false,
    description: 'JWT expiration time',
    defaultValue: '24h',
  },
  {
    name: 'CORS_ORIGIN',
    required: false,
    description: 'CORS allowed origins',
    defaultValue: 'http://localhost:3000',
  },
  {
    name: 'AWS_REGION',
    required: false,
    description: 'AWS region for services (automatically available in Lambda)',
    defaultValue: 'ap-south-1',
  },
  {
    name: 'S3_BUCKET_NAME',
    required: true,
    description: 'S3 bucket for file storage',
  },
  {
    name: 'AWS_ACCESS_KEY_ID',
    required: false,
    description: 'AWS access key (optional if using IAM roles)',
  },
  {
    name: 'AWS_SECRET_ACCESS_KEY',
    required: false,
    description: 'AWS secret key (optional if using IAM roles)',
  },
]

function validateEnvironment(): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []
  let isValid = true

  console.log('🔍 Validating Backend Environment Variables...\n')

  // Check if .env file exists
  const envPath = join(process.cwd(), '.env')
  if (!existsSync(envPath)) {
    warnings.push('No .env file found. Using system environment variables.')
  }

  // Validate each environment variable
  for (const envVar of REQUIRED_ENV_VARS) {
    const value = process.env[envVar.name]

    if (!value) {
      if (envVar.required) {
        errors.push(
          `❌ ${envVar.name} is required but not set. ${envVar.description}`
        )
        isValid = false
      } else if (envVar.defaultValue) {
        warnings.push(
          `⚠️  ${envVar.name} not set, using default: ${envVar.defaultValue}`
        )
        process.env[envVar.name] = envVar.defaultValue
      } else {
        warnings.push(
          `⚠️  ${envVar.name} is optional but not set. ${envVar.description}`
        )
      }
    } else {
      // Validate the value if validator is provided
      if (envVar.validator && !envVar.validator(value)) {
        errors.push(`❌ ${envVar.name} has invalid value: ${value}`)
        isValid = false
      } else {
        console.log(`✅ ${envVar.name}: Set and valid`)
      }
    }
  }

  // Additional validations
  if (process.env.NODE_ENV === 'production') {
    // Production-specific validations
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 64) {
      errors.push(
        '❌ JWT_SECRET should be at least 64 characters in production'
      )
      isValid = false
    }

    if (process.env.CORS_ORIGIN === '*') {
      errors.push('❌ CORS_ORIGIN should not be wildcard (*) in production')
      isValid = false
    }
  }

  const summary = `Environment validation ${isValid ? 'PASSED' : 'FAILED'}. ${errors.length} errors, ${warnings.length} warnings.`

  return {
    isValid,
    errors,
    warnings,
    summary,
  }
}

function main() {
  const result = validateEnvironment()

  console.log('\n📋 Validation Summary:')
  console.log('======================')

  if (result.warnings.length > 0) {
    console.log('\n⚠️  Warnings:')
    result.warnings.forEach(warning => console.log(`  ${warning}`))
  }

  if (result.errors.length > 0) {
    console.log('\n❌ Errors:')
    result.errors.forEach(error => console.log(`  ${error}`))
  }

  console.log(`\n${result.summary}`)

  if (!result.isValid) {
    console.log('\n💡 To fix these issues:')
    console.log('1. Create a .env file in the backend directory')
    console.log('2. Copy .env.example to .env and fill in the required values')
    console.log('3. Ensure all required environment variables are set')
    process.exit(1)
  } else {
    console.log('\n✅ Environment validation passed!')
    process.exit(0)
  }
}

// Run validation if this file is executed directly
if (require.main === module) {
  main()
}

export { validateEnvironment, ValidationResult }
