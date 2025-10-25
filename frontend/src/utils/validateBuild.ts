#!/usr/bin/env ts-node

/**
 * Frontend Build Configuration Validation Utility
 * Validates environment variables and build configuration
 */

import { existsSync } from 'fs'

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

const FRONTEND_ENV_VARS: EnvVariable[] = [
  {
    name: 'VITE_API_BASE_URL',
    required: true,
    description: 'Backend API base URL',
    validator: value =>
      value.startsWith('http://') || value.startsWith('https://'),
  },
  {
    name: 'VITE_APP_NAME',
    required: false,
    description: 'Application name',
    defaultValue: 'Srujana Online',
  },
  {
    name: 'VITE_APP_VERSION',
    required: false,
    description: 'Application version',
    defaultValue: '1.0.0',
  },
  {
    name: 'VITE_ENVIRONMENT',
    required: false,
    description: 'Environment name',
    defaultValue: 'development',
    validator: value =>
      ['development', 'staging', 'production'].includes(value),
  },
  {
    name: 'VITE_ENABLE_PWA',
    required: false,
    description: 'Enable PWA features',
    defaultValue: 'true',
    validator: value => ['true', 'false'].includes(value.toLowerCase()),
  },
]

function validateFrontendBuild(): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []
  let isValid = true

  console.log('🔍 Validating Frontend Build Configuration...\n')

  // Load environment variables from import.meta.env (Vite style)
  const env = process.env

  // Validate each environment variable
  for (const envVar of FRONTEND_ENV_VARS) {
    const value = env[envVar.name]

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
        console.log(`✅ ${envVar.name}: ${value}`)
      }
    }
  }

  // Additional build-specific validations
  const environment = env.VITE_ENVIRONMENT || env.NODE_ENV || 'development'

  if (environment === 'production') {
    // Production-specific validations
    if (env.VITE_API_BASE_URL?.includes('localhost')) {
      errors.push('❌ VITE_API_BASE_URL should not use localhost in production')
      isValid = false
    }

    if (!env.VITE_API_BASE_URL?.startsWith('https://')) {
      warnings.push('⚠️  VITE_API_BASE_URL should use HTTPS in production')
    }
  }

  // Check if required build files exist
  const requiredFiles = [
    'index.html',
    'src/main.tsx',
    'src/App.tsx',
    'vite.config.ts',
    'package.json',
  ]

  for (const file of requiredFiles) {
    if (existsSync(file)) {
      console.log(`✅ Required file exists: ${file}`)
    } else {
      errors.push(`❌ Required file missing: ${file}`)
      isValid = false
    }
  }

  const summary = `Frontend build validation ${isValid ? 'PASSED' : 'FAILED'}. ${errors.length} errors, ${warnings.length} warnings.`

  return {
    isValid,
    errors,
    warnings,
    summary,
  }
}

function main() {
  const result = validateFrontendBuild()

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
    console.log('1. Create a .env file in the frontend directory')
    console.log('2. Copy .env.example to .env and fill in the required values')
    console.log('3. Ensure all required files are present')
    process.exit(1)
  } else {
    console.log('\n✅ Frontend build validation passed!')
    process.exit(0)
  }
}

// Run validation if this file is executed directly
main()

export { validateFrontendBuild }
