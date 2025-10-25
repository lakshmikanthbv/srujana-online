import jwt from 'jsonwebtoken'
import config from '../config'

export interface JwtPayload {
  id: string
  email: string
  role: string
  iat?: number // Issued at
  exp?: number // Expires at
  iss?: string // Issuer
  aud?: string // Audience
}

export const generateToken = (payload: JwtPayload): string => {
  return jwt.sign(payload, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN || '24h',
    issuer: 'srujana-online-api',
    audience: 'srujana-online-users',
    algorithm: 'HS256',
  } as jwt.SignOptions)
}

/**
 * Generate refresh token (longer expiry, different secret)
 */
export const generateRefreshToken = (payload: JwtPayload): string => {
  const refreshSecret = config.JWT_SECRET + '-refresh'

  return jwt.sign(payload, refreshSecret, {
    expiresIn: '7d',
    issuer: 'srujana-online-api',
    audience: 'srujana-online-refresh',
    algorithm: 'HS256',
  } as jwt.SignOptions)
}

export const verifyToken = (token: string): JwtPayload => {
  try {
    const options: jwt.VerifyOptions = {
      issuer: 'srujana-online-api',
      audience: 'srujana-online-users',
      algorithms: ['HS256'],
      clockTolerance: 30,
    }

    const decoded = jwt.verify(token, config.JWT_SECRET, options)
    return decoded as JwtPayload
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error('TOKEN_EXPIRED')
    } else if (error instanceof jwt.JsonWebTokenError) {
      throw new Error('INVALID_TOKEN')
    } else if (error instanceof jwt.NotBeforeError) {
      throw new Error('TOKEN_NOT_ACTIVE')
    } else {
      throw new Error('TOKEN_VERIFICATION_FAILED')
    }
  }
}

/**
 * Verify refresh token
 */
export const verifyRefreshToken = (token: string): JwtPayload => {
  try {
    const refreshSecret = config.JWT_SECRET + '-refresh'
    const options: jwt.VerifyOptions = {
      issuer: 'srujana-online-api',
      audience: 'srujana-online-refresh',
      algorithms: ['HS256'],
      clockTolerance: 30,
    }

    const decoded = jwt.verify(token, refreshSecret, options)
    return decoded as JwtPayload
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error('REFRESH_TOKEN_EXPIRED')
    } else if (error instanceof jwt.JsonWebTokenError) {
      throw new Error('INVALID_REFRESH_TOKEN')
    } else {
      throw new Error('REFRESH_TOKEN_VERIFICATION_FAILED')
    }
  }
}

export const extractTokenFromHeader = (authHeader?: string): string | null => {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }

  const token = authHeader.substring(7) // Remove 'Bearer ' prefix

  // Basic token format validation
  if (!token || token.length < 10) {
    return null
  }

  // Check if token has the expected JWT structure (header.payload.signature)
  const parts = token.split('.')
  if (parts.length !== 3) {
    return null
  }

  return token
}

/**
 * Decode token without verification (for debugging)
 */
export const decodeToken = (token: string): any => {
  try {
    return jwt.decode(token, { complete: true })
  } catch (error) {
    return null
  }
}

/**
 * Check if token is expired without verification
 */
export const isTokenExpired = (token: string): boolean => {
  try {
    const decoded = jwt.decode(token) as any
    if (!decoded || !decoded.exp) {
      return true
    }

    const currentTime = Math.floor(Date.now() / 1000)
    return decoded.exp < currentTime
  } catch (error) {
    return true
  }
}

/**
 * Get token expiration time
 */
export const getTokenExpiration = (token: string): Date | null => {
  try {
    const decoded = jwt.decode(token) as any
    if (!decoded || !decoded.exp) {
      return null
    }

    return new Date(decoded.exp * 1000)
  } catch (error) {
    return null
  }
}

/**
 * Validate JWT secret strength
 */
export const validateJWTSecret = (): {
  isValid: boolean
  warnings: string[]
  errors: string[]
} => {
  const warnings: string[] = []
  const errors: string[] = []
  const secret = config.JWT_SECRET

  if (!secret) {
    errors.push('JWT secret is not configured')
    return { isValid: false, warnings, errors }
  }

  // Check secret length
  if (secret.length < 32) {
    errors.push('JWT secret should be at least 32 characters long')
  } else if (secret.length < 64) {
    warnings.push(
      'JWT secret should be at least 64 characters for better security'
    )
  }

  // Check secret complexity
  const hasUppercase = /[A-Z]/.test(secret)
  const hasLowercase = /[a-z]/.test(secret)
  const hasNumbers = /[0-9]/.test(secret)
  const hasSpecialChars = /[^A-Za-z0-9]/.test(secret)

  if (!hasUppercase || !hasLowercase || !hasNumbers) {
    warnings.push('JWT secret should contain uppercase, lowercase, and numbers')
  }

  if (!hasSpecialChars) {
    warnings.push(
      'JWT secret should contain special characters for better security'
    )
  }

  // Check for common weak secrets
  const weakSecrets = [
    'secret',
    'your-secret-key',
    'change-this',
    'jwt-secret',
    'default-secret',
    'fallback-secret',
  ]

  if (weakSecrets.some(weak => secret.toLowerCase().includes(weak))) {
    errors.push('JWT secret appears to be a default or weak value')
  }

  return {
    isValid: errors.length === 0,
    warnings,
    errors,
  }
}
