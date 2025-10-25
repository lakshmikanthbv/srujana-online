/**
 * Security Configuration
 * Centralized security settings for headers, CSP, and other security measures
 */

import config from './index'

interface CSPDirectives {
  [key: string]: string[] | boolean | null
}

// Helmet-compatible CSP directives
interface HelmetCSPDirectives {
  [key: string]: string[] | boolean
}

// Type guard to check if a CSP directive is a string array
function isStringArray(value: string[] | boolean | null): value is string[] {
  return Array.isArray(value)
}

interface SecurityConfig {
  csp: CSPDirectives
  hsts: {
    maxAge: number
    includeSubDomains: boolean
    preload: boolean
  }
  rateLimit: {
    windowMs: number
    max: number
    skipSuccessfulRequests: boolean
  }
  cors: {
    origin: string | string[] | boolean
    credentials: boolean
    methods: string[]
    allowedHeaders: string[]
  }
}

/**
 * Generate environment-specific CSP directives
 */
function generateCSPDirectives(): CSPDirectives {
  const isProduction = config.NODE_ENV === 'production'
  const isDevelopment = config.NODE_ENV === 'development'

  // Base CSP directives
  const baseDirectives: CSPDirectives = {
    defaultSrc: ["'self'"],
    styleSrc: [
      "'self'",
      "'unsafe-inline'", // Required for some CSS frameworks
      'https://fonts.googleapis.com',
    ],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:', 'https:'],
    mediaSrc: ["'self'", 'https:', 'data:'],
    scriptSrc: ["'self'"],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    manifestSrc: ["'self'"],
    workerSrc: ["'self'"],
  }

  // Add S3 bucket to image sources if configured
  if (
    config.AWS.S3_BUCKET_NAME &&
    config.AWS.REGION &&
    isStringArray(baseDirectives.imgSrc)
  ) {
    baseDirectives.imgSrc.push(
      `https://${config.AWS.S3_BUCKET_NAME}.s3.${config.AWS.REGION}.amazonaws.com`
    )
  }

  // Add AWS API Gateway to connect sources
  if (isStringArray(baseDirectives.connectSrc)) {
    baseDirectives.connectSrc.push(
      `https://*.execute-api.${config.AWS.REGION}.amazonaws.com`,
      'https://*.amazonaws.com'
    )
  }

  // Environment-specific adjustments
  if (isDevelopment) {
    // Allow localhost connections in development
    if (isStringArray(baseDirectives.connectSrc)) {
      baseDirectives.connectSrc.push(
        'http://localhost:*',
        'ws://localhost:*',
        'wss://localhost:*'
      )
    }

    // Allow eval for development tools
    if (isStringArray(baseDirectives.scriptSrc)) {
      baseDirectives.scriptSrc.push("'unsafe-eval'")
    }

    // Allow inline styles for development
    if (isStringArray(baseDirectives.styleSrc)) {
      baseDirectives.styleSrc.push("'unsafe-inline'")
    }
  }

  if (isProduction) {
    // Enable upgrade insecure requests in production
    baseDirectives.upgradeInsecureRequests = []

    // Add CSP reporting in production
    baseDirectives.reportUri = ['/api/security/csp-report']

    // Stricter script policy in production
    // Remove unsafe-eval if it was added
    if (isStringArray(baseDirectives.scriptSrc)) {
      baseDirectives.scriptSrc = baseDirectives.scriptSrc.filter(
        (src: string) => src !== "'unsafe-eval'"
      )
    }
  }

  return baseDirectives
}

/**
 * Generate CORS configuration based on environment
 */
function generateCORSConfig(): SecurityConfig['cors'] {
  const isProduction = config.NODE_ENV === 'production'
  const corsOrigin = config.CORS_ORIGIN

  let origin: string | string[] | boolean = false

  if (corsOrigin) {
    if (corsOrigin === '*') {
      origin = !isProduction // Only allow wildcard in non-production
    } else {
      // Parse comma-separated origins
      origin = corsOrigin
        .split(',')
        .map(o => o.trim())
        .filter(o => o.length > 0)
    }
  }

  return {
    origin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'HEAD'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Origin',
      'Cache-Control',
      'X-File-Name',
    ],
  }
}

/**
 * Generate rate limiting configuration
 */
function generateRateLimitConfig(): SecurityConfig['rateLimit'] {
  const isProduction = config.NODE_ENV === 'production'

  return {
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    max: isProduction
      ? config.RATE_LIMIT_MAX_REQUESTS
      : config.RATE_LIMIT_MAX_REQUESTS * 2,
    skipSuccessfulRequests: true,
  }
}

/**
 * Get complete security configuration
 */
export function getSecurityConfig(): SecurityConfig {
  return {
    csp: generateCSPDirectives(),
    hsts: {
      maxAge: 31536000, // 1 year
      includeSubDomains: true,
      preload: config.NODE_ENV === 'production',
    },
    rateLimit: generateRateLimitConfig(),
    cors: generateCORSConfig(),
  }
}

/**
 * Get CSP directives as a string (for manual header setting)
 */
export function getCSPString(): string {
  const directives = generateCSPDirectives()

  return Object.entries(directives)
    .filter(([_, value]) => value !== null && value !== false)
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        return `${kebabCase(key)} ${value.join(' ')}`
      } else if (
        value === true ||
        (Array.isArray(value) && value.length === 0)
      ) {
        return kebabCase(key)
      }
      return ''
    })
    .filter(directive => directive.length > 0)
    .join('; ')
}

/**
 * Validate security configuration
 */
export function validateSecurityConfig(): {
  isValid: boolean
  warnings: string[]
  errors: string[]
} {
  const warnings: string[] = []
  const errors: string[] = []
  const securityConfig = getSecurityConfig()

  // Check CSP configuration
  if (
    isStringArray(securityConfig.csp.scriptSrc) &&
    securityConfig.csp.scriptSrc.includes("'unsafe-eval'") &&
    config.NODE_ENV === 'production'
  ) {
    errors.push('unsafe-eval should not be used in production CSP')
  }

  if (
    isStringArray(securityConfig.csp.styleSrc) &&
    securityConfig.csp.styleSrc.includes("'unsafe-inline'")
  ) {
    warnings.push(
      'unsafe-inline in styleSrc reduces security - consider using nonces'
    )
  }

  // Check CORS configuration
  if (securityConfig.cors.origin === true) {
    errors.push('Wildcard CORS origin should not be used in production')
  }

  if (
    typeof securityConfig.cors.origin === 'string' &&
    securityConfig.cors.origin.includes('localhost') &&
    config.NODE_ENV === 'production'
  ) {
    errors.push('localhost CORS origin should not be used in production')
  }

  // Check HSTS configuration
  if (securityConfig.hsts.maxAge < 31536000) {
    warnings.push('HSTS max-age should be at least 1 year (31536000 seconds)')
  }

  // Check rate limiting
  if (securityConfig.rateLimit.max > 1000) {
    warnings.push(
      'Rate limit seems very high - consider lowering for better protection'
    )
  }

  return {
    isValid: errors.length === 0,
    warnings,
    errors,
  }
}

/**
 * Get security headers for manual setting
 */
export function getSecurityHeaders(): Record<string, string> {
  const config = getSecurityConfig()

  return {
    'Content-Security-Policy': getCSPString(),
    'Strict-Transport-Security': `max-age=${config.hsts.maxAge}${config.hsts.includeSubDomains ? '; includeSubDomains' : ''}${config.hsts.preload ? '; preload' : ''}`,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cross-Origin-Embedder-Policy': 'credentialless',
  }
}

/**
 * Utility function to convert camelCase to kebab-case
 */
function kebabCase(str: string): string {
  return str.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

/**
 * Convert CSP directives to helmet-compatible format
 */
function convertCSPForHelmet(csp: CSPDirectives): HelmetCSPDirectives {
  const helmetCSP: HelmetCSPDirectives = {}

  Object.entries(csp).forEach(([key, value]) => {
    if (value === null) {
      // Skip null values
      return
    } else if (value === true || (Array.isArray(value) && value.length === 0)) {
      // Convert empty arrays to true for helmet
      helmetCSP[key] = true
    } else if (Array.isArray(value)) {
      helmetCSP[key] = value
    } else {
      helmetCSP[key] = value
    }
  })

  return helmetCSP
}

/**
 * Security middleware factory
 */
export function createSecurityMiddleware() {
  const securityConfig = getSecurityConfig()

  return {
    helmet: {
      contentSecurityPolicy: {
        directives: convertCSPForHelmet(securityConfig.csp),
      },
      hsts: securityConfig.hsts,
      crossOriginEmbedderPolicy: false, // Allow audio embedding
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      originAgentCluster: true,
      noSniff: true,
      frameguard: { action: 'deny' },
      xssFilter: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    },
    cors: securityConfig.cors,
    rateLimit: securityConfig.rateLimit,
  }
}
