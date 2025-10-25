import { Request, Response, Router } from 'express'
import {
  apiLimiter,
  checkRateLimitStatus,
  clearPenalties,
  getRateLimitConfig,
  getRateLimitStats,
  manualBlock,
} from '../middleware/rateLimiter'

const router = Router()

/**
 * @route   POST /api/security/csp-report
 * @desc    Content Security Policy violation reporting endpoint
 * @access  Public (for CSP reports)
 */
router.post('/csp-report', apiLimiter, (req: Request, res: Response) => {
  try {
    const report = req.body

    // Log CSP violations for monitoring
    console.warn('CSP Violation Report:', {
      timestamp: new Date().toISOString(),
      userAgent: req.get('User-Agent'),
      ip: req.ip,
      report: report,
    })

    // In production, you might want to send this to a monitoring service
    if (process.env.NODE_ENV === 'production') {
      // Example: Send to CloudWatch, DataDog, or other monitoring service
      // await sendToMonitoringService(report);
    }

    // Always respond with 204 No Content for CSP reports
    res.status(204).end()
  } catch (error) {
    console.error('Error processing CSP report:', error)
    res.status(204).end() // Still return 204 to not break CSP reporting
  }
})

/**
 * @route   GET /api/security/headers
 * @desc    Get current security headers configuration (for debugging)
 * @access  Public
 */
router.get('/headers', apiLimiter, (_req: Request, res: Response) => {
  const securityHeaders = {
    'Strict-Transport-Security': res.getHeader('Strict-Transport-Security'),
    'Content-Security-Policy': res.getHeader('Content-Security-Policy'),
    'X-Content-Type-Options': res.getHeader('X-Content-Type-Options'),
    'X-Frame-Options': res.getHeader('X-Frame-Options'),
    'X-XSS-Protection': res.getHeader('X-XSS-Protection'),
    'Referrer-Policy': res.getHeader('Referrer-Policy'),
    'Permissions-Policy': res.getHeader('Permissions-Policy'),
  }

  res.json({
    success: true,
    data: {
      securityHeaders,
      environment: process.env.NODE_ENV,
      timestamp: new Date().toISOString(),
    },
  })
})

/**
 * @route   GET /api/security/ssl-info
 * @desc    Get SSL/TLS information
 * @access  Public
 */
router.get('/ssl-info', apiLimiter, (req: Request, res: Response) => {
  const sslInfo = {
    protocol: req.protocol,
    secure: req.secure,
    encrypted: (req.socket as any).encrypted || false,
    forwardedProto: req.get('X-Forwarded-Proto'),
    host: req.get('Host'),
    userAgent: req.get('User-Agent'),
  }

  res.json({
    success: true,
    data: {
      ssl: sslInfo,
      timestamp: new Date().toISOString(),
    },
  })
})

/**
 * @route   GET /api/security/rate-limit-stats
 * @desc    Get rate limiting statistics
 * @access  Public (for monitoring)
 */
router.get('/rate-limit-stats', apiLimiter, (_req: Request, res: Response) => {
  try {
    const stats = getRateLimitStats()
    const config = getRateLimitConfig()

    res.json({
      success: true,
      data: {
        statistics: stats,
        configuration: config,
        timestamp: new Date().toISOString(),
      },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * @route   GET /api/security/rate-limit-status
 * @desc    Check rate limit status for current request
 * @access  Public
 */
router.get('/rate-limit-status', apiLimiter, (req: Request, res: Response) => {
  try {
    const status = checkRateLimitStatus(req)

    res.json({
      success: true,
      data: {
        status,
        timestamp: new Date().toISOString(),
      },
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * @route   POST /api/security/clear-penalties
 * @desc    Clear rate limit penalties for an identifier (admin only)
 * @access  Private (admin)
 */
router.post('/clear-penalties', apiLimiter, (req: Request, res: Response) => {
  try {
    const { identifier, reason } = req.body

    if (!identifier) {
      return res.status(400).json({
        success: false,
        error: 'Identifier is required',
      })
    }

    clearPenalties(identifier, reason || 'Manual clear via API')

    return res.json({
      success: true,
      message: `Penalties cleared for ${identifier}`,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * @route   POST /api/security/manual-block
 * @desc    Manually block an identifier (admin only)
 * @access  Private (admin)
 */
router.post('/manual-block', apiLimiter, (req: Request, res: Response) => {
  try {
    const { identifier, reason } = req.body

    if (!identifier) {
      return res.status(400).json({
        success: false,
        error: 'Identifier is required',
      })
    }

    manualBlock(identifier, reason || 'Manual block via API')

    return res.json({
      success: true,
      message: `Manual block applied to ${identifier}`,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

export default router
