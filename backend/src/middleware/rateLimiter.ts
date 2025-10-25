import { Request, Response } from 'express'
import rateLimit from 'express-rate-limit'
import config from '../config'

// Rate limiting statistics
interface RateLimitStats {
  totalRequests: number
  blockedRequests: number
  uniqueIPs: Set<string>
  topOffenders: Map<string, number>
  lastReset: Date
}

const rateLimitStats: RateLimitStats = {
  totalRequests: 0,
  blockedRequests: 0,
  uniqueIPs: new Set(),
  topOffenders: new Map(),
  lastReset: new Date(),
}

// Enhanced key generator for rate limiting
const generateKey = (req: Request): string => {
  // Use user ID if authenticated, otherwise use IP
  const userId = (req as any).user?.id
  return userId ? `user:${userId}` : `ip:${req.ip}`
}

// Track rate limiting statistics
const trackRateLimit = (req: Request, blocked: boolean = false): void => {
  rateLimitStats.totalRequests++
  rateLimitStats.uniqueIPs.add(req.ip || 'unknown')

  if (blocked) {
    rateLimitStats.blockedRequests++

    // Track top offenders
    const key = generateKey(req)
    const currentCount = rateLimitStats.topOffenders.get(key) || 0
    rateLimitStats.topOffenders.set(key, currentCount + 1)

    // Keep only top 10 offenders
    if (rateLimitStats.topOffenders.size > 10) {
      const sortedOffenders = Array.from(rateLimitStats.topOffenders.entries())
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
      rateLimitStats.topOffenders = new Map(sortedOffenders)
    }
  }
}

// Progressive penalty system - increases penalty for repeat offenders
const getProgressivePenalty = (req: Request): number => {
  const key = generateKey(req)
  const offenseCount = rateLimitStats.topOffenders.get(key) || 0

  // Base penalty is 1x, increases by 0.5x for each offense up to 5x max
  return Math.min(1 + offenseCount * 0.5, 5)
}

// Enhanced rate limit handler with logging and progressive penalties
const createRateLimitHandler = (limitType: string) => {
  return (req: Request, res: Response) => {
    const penalty = getProgressivePenalty(req)
    const baseRetryAfter = limitType === 'auth' ? 900 : 60 // 15 min for auth, 1 min for others
    const retryAfter = Math.round(baseRetryAfter * penalty)

    trackRateLimit(req, true)

    console.warn(`${limitType} rate limit exceeded:`, {
      ip: req.ip,
      path: req.path,
      userAgent: req.get('User-Agent'),
      penalty: `${penalty}x`,
      retryAfter: `${retryAfter}s`,
      totalBlocked: rateLimitStats.blockedRequests,
    })

    res.status(429).json({
      success: false,
      error: {
        message: `Too many ${limitType} requests, please try again later`,
        code: `${limitType.toUpperCase()}_RATE_LIMIT_EXCEEDED`,
        retryAfter,
        penalty:
          penalty > 1
            ? `Increased penalty due to repeated violations (${penalty}x)`
            : undefined,
      },
    })
  }
}

// General API rate limiter with enhanced configuration
export const apiLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  max: config.RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: generateKey,
  message: {
    success: false,
    error: {
      message: 'Too many requests from this IP, please try again later',
      code: 'RATE_LIMIT_EXCEEDED',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler('api'),
})

// Strict rate limiter for authentication endpoints
export const authLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  max: config.AUTH_RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: (req: Request) => `auth:${req.ip}`,
  message: {
    success: false,
    error: {
      message: 'Too many authentication attempts, please try again later',
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Don't count successful requests
  handler: createRateLimitHandler('auth'),
})

// Strict rate limiter for file upload endpoints
export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 uploads per hour per user/IP
  keyGenerator: generateKey,
  message: {
    success: false,
    error: {
      message: 'Too many file uploads, please try again later',
      code: 'UPLOAD_RATE_LIMIT_EXCEEDED',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler('upload'),
})

// Admin action rate limiter
export const adminLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 admin actions per minute
  keyGenerator: generateKey,
  message: {
    success: false,
    error: {
      message: 'Too many admin actions, please slow down',
      code: 'ADMIN_RATE_LIMIT_EXCEEDED',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler('admin'),
})

/**
 * Get rate limiting statistics
 */
export const getRateLimitStats = () => {
  const uptime = Date.now() - rateLimitStats.lastReset.getTime()
  const requestsPerMinute = rateLimitStats.totalRequests / (uptime / 60000)
  const blockRate =
    rateLimitStats.totalRequests > 0
      ? (
          (rateLimitStats.blockedRequests / rateLimitStats.totalRequests) *
          100
        ).toFixed(2)
      : '0.00'

  return {
    totalRequests: rateLimitStats.totalRequests,
    blockedRequests: rateLimitStats.blockedRequests,
    uniqueIPs: rateLimitStats.uniqueIPs.size,
    blockRate: `${blockRate}%`,
    requestsPerMinute: Math.round(requestsPerMinute * 100) / 100,
    topOffenders: Array.from(rateLimitStats.topOffenders.entries())
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([key, count]) => ({ identifier: key, violations: count })),
    uptime: Math.round(uptime / 1000), // seconds
    lastReset: rateLimitStats.lastReset,
  }
}

/**
 * Reset rate limiting statistics
 */
export const resetRateLimitStats = () => {
  rateLimitStats.totalRequests = 0
  rateLimitStats.blockedRequests = 0
  rateLimitStats.uniqueIPs.clear()
  rateLimitStats.topOffenders.clear()
  rateLimitStats.lastReset = new Date()

  console.log('📊 Rate limiting statistics reset')
}

/**
 * Check if an IP/user is currently being penalized
 */
export const checkRateLimitStatus = (req: Request) => {
  const key = generateKey(req)
  const violations = rateLimitStats.topOffenders.get(key) || 0
  const penalty = getProgressivePenalty(req)

  return {
    identifier: key,
    violations,
    penalty,
    isPenalized: penalty > 1,
    status: violations === 0 ? 'clean' : violations < 3 ? 'warning' : 'blocked',
  }
}

/**
 * Manually block an IP/user (for security incidents)
 */
export const manualBlock = (
  identifier: string,
  reason: string = 'Manual block'
) => {
  rateLimitStats.topOffenders.set(identifier, 10) // High violation count

  console.warn(`🚫 Manual block applied:`, {
    identifier,
    reason,
    timestamp: new Date().toISOString(),
  })
}

/**
 * Remove penalties for an IP/user (for false positives)
 */
export const clearPenalties = (
  identifier: string,
  reason: string = 'Manual clear'
) => {
  rateLimitStats.topOffenders.delete(identifier)

  console.log(`✅ Penalties cleared:`, {
    identifier,
    reason,
    timestamp: new Date().toISOString(),
  })
}

/**
 * Get rate limiting configuration summary
 */
export const getRateLimitConfig = () => {
  return {
    api: {
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      max: config.RATE_LIMIT_MAX_REQUESTS,
      windowMinutes: config.RATE_LIMIT_WINDOW_MS / 60000,
    },
    auth: {
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      max: config.AUTH_RATE_LIMIT_MAX_REQUESTS,
      windowMinutes: config.RATE_LIMIT_WINDOW_MS / 60000,
    },
    upload: {
      windowMs: 60 * 60 * 1000,
      max: 10,
      windowMinutes: 60,
    },
    admin: {
      windowMs: 60 * 1000,
      max: 30,
      windowMinutes: 1,
    },
  }
}
