/**
 * Environment validation utilities for production deployment
 */

interface ValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
}

/**
 * Validate frontend environment configuration
 */
export const validateFrontendEnvironment = (): ValidationResult => {
  const errors: string[] = []
  const warnings: string[] = []

  // Check required environment variables
  const requiredEnvVars = ['VITE_API_BASE_URL']

  const optionalEnvVars = ['VITE_APP_NAME', 'VITE_APP_VERSION']

  // Validate required variables
  requiredEnvVars.forEach(varName => {
    const value = import.meta.env[varName]
    if (!value) {
      errors.push(`Missing required environment variable: ${varName}`)
    } else if (varName === 'VITE_API_BASE_URL' && !isValidUrl(value)) {
      errors.push(`Invalid API base URL: ${value}`)
    }
  })

  // Check optional variables
  optionalEnvVars.forEach(varName => {
    const value = import.meta.env[varName]
    if (!value) {
      warnings.push(`Optional environment variable not set: ${varName}`)
    }
  })

  // Production-specific checks
  if (import.meta.env.PROD) {
    const apiUrl = import.meta.env.VITE_API_BASE_URL
    if (
      apiUrl &&
      (apiUrl.includes('localhost') || apiUrl.includes('127.0.0.1'))
    ) {
      errors.push('Production build should not use localhost API URL')
    }

    if (!import.meta.env.VITE_APP_VERSION) {
      warnings.push('App version not specified for production build')
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  }
}

/**
 * Validate API connectivity
 */
export const validateApiConnectivity = async (): Promise<ValidationResult> => {
  const errors: string[] = []
  const warnings: string[] = []

  try {
    const apiUrl = import.meta.env.VITE_API_BASE_URL
    if (!apiUrl) {
      errors.push('API base URL not configured')
      return { isValid: false, errors, warnings }
    }

    // Test basic connectivity
    const response = await fetch(`${apiUrl}/health`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      if (response.status === 404) {
        warnings.push(
          'Health endpoint not found - API may not have health check'
        )
      } else {
        errors.push(`API health check failed with status: ${response.status}`)
      }
    }
  } catch (error) {
    errors.push(
      `Failed to connect to API: ${error instanceof Error ? error.message : 'Unknown error'}`
    )
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  }
}

/**
 * Validate PWA configuration
 */
export const validatePWAConfiguration = (): ValidationResult => {
  const errors: string[] = []
  const warnings: string[] = []

  // Check service worker support
  if (!('serviceWorker' in navigator)) {
    warnings.push('Service Worker not supported in this browser')
  }

  // Check manifest
  const manifestLink = document.querySelector('link[rel="manifest"]')
  if (!manifestLink) {
    errors.push('Web app manifest not found')
  }

  // Check HTTPS in production
  if (import.meta.env.PROD && location.protocol !== 'https:') {
    errors.push('HTTPS required for PWA features in production')
  }

  // Check for required PWA features
  if (!('PushManager' in window)) {
    warnings.push('Push notifications not supported')
  }

  if (!('Notification' in window)) {
    warnings.push('Notifications not supported')
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  }
}

/**
 * Validate browser compatibility
 */
export const validateBrowserCompatibility = (): ValidationResult => {
  const errors: string[] = []
  const warnings: string[] = []

  const requiredFeatures = [
    {
      name: 'ES6 Modules',
      check: () => 'import' in document.createElement('script'),
    },
    { name: 'Fetch API', check: () => 'fetch' in window },
    { name: 'Local Storage', check: () => 'localStorage' in window },
    { name: 'Session Storage', check: () => 'sessionStorage' in window },
  ]

  const optionalFeatures = [
    {
      name: 'Web Audio API',
      check: () => 'AudioContext' in window || 'webkitAudioContext' in window,
    },
    { name: 'File API', check: () => 'File' in window },
    { name: 'Touch Events', check: () => 'ontouchstart' in window },
  ]

  requiredFeatures.forEach(feature => {
    if (!feature.check()) {
      errors.push(`Required feature not supported: ${feature.name}`)
    }
  })

  optionalFeatures.forEach(feature => {
    if (!feature.check()) {
      warnings.push(`Optional feature not supported: ${feature.name}`)
    }
  })

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  }
}

/**
 * Run comprehensive environment validation
 */
export const runEnvironmentValidation = async (): Promise<{
  overall: ValidationResult
  frontend: ValidationResult
  api: ValidationResult
  pwa: ValidationResult
  browser: ValidationResult
}> => {
  console.log('🔍 Running environment validation...')

  const frontend = validateFrontendEnvironment()
  const api = await validateApiConnectivity()
  const pwa = validatePWAConfiguration()
  const browser = validateBrowserCompatibility()

  const allErrors = [
    ...frontend.errors,
    ...api.errors,
    ...pwa.errors,
    ...browser.errors,
  ]

  const allWarnings = [
    ...frontend.warnings,
    ...api.warnings,
    ...pwa.warnings,
    ...browser.warnings,
  ]

  const overall: ValidationResult = {
    isValid: allErrors.length === 0,
    errors: allErrors,
    warnings: allWarnings,
  }

  // Log results
  if (overall.isValid) {
    console.log('✅ Environment validation passed')
  } else {
    console.error('❌ Environment validation failed')
    overall.errors.forEach(error => console.error(`  - ${error}`))
  }

  if (overall.warnings.length > 0) {
    console.warn('⚠️ Environment validation warnings:')
    overall.warnings.forEach(warning => console.warn(`  - ${warning}`))
  }

  return {
    overall,
    frontend,
    api,
    pwa,
    browser,
  }
}

/**
 * Utility functions
 */
const isValidUrl = (url: string): boolean => {
  try {
    new URL(url)
    return true
  } catch {
    return false
  }
}

/**
 * Get environment info for debugging
 */
export const getEnvironmentInfo = () => {
  return {
    mode: import.meta.env.MODE,
    dev: import.meta.env.DEV,
    prod: import.meta.env.PROD,
    baseUrl: import.meta.env.BASE_URL,
    apiUrl: import.meta.env.VITE_API_BASE_URL,
    appName: import.meta.env.VITE_APP_NAME,
    appVersion: import.meta.env.VITE_APP_VERSION,
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    language: navigator.language,
    cookieEnabled: navigator.cookieEnabled,
    onLine: navigator.onLine,
    protocol: location.protocol,
    host: location.host,
    pathname: location.pathname,
  }
}
