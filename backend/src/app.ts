import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import config from './config'
import {
  createSecurityMiddleware,
  validateSecurityConfig,
} from './config/security'
import { errorHandler, notFoundHandler } from './middleware/errorHandler'
import { apiLimiter } from './middleware/rateLimiter'
import { logError, logWarn } from './utils/logger'
import { performanceMiddleware } from './utils/performanceOptimizer'

const app = express()

// Validate security configuration on startup
const securityValidation = validateSecurityConfig()
if (!securityValidation.isValid) {
  logError('Security configuration validation failed', undefined, {
    errors: securityValidation.errors,
    environment: config.NODE_ENV,
  })
  process.exit(1)
}
if (securityValidation.warnings.length > 0) {
  logWarn('Security configuration warnings detected', {
    warnings: securityValidation.warnings,
    environment: config.NODE_ENV,
  })
}

// Get security middleware configuration
const securityMiddleware = createSecurityMiddleware()

// Performance tracking middleware (should be first)
app.use(performanceMiddleware)

// Enhanced security middleware with centralized configuration
app.use(helmet(securityMiddleware.helmet as any))

// Additional custom security headers
app.use((req, res, next) => {
  // Security headers for API responses
  res.setHeader('X-API-Version', '1.0.0')
  res.setHeader('X-Powered-By', 'Srujana Online API')

  // Cache control for API responses
  if (req.path.startsWith('/api/')) {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    )
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')
    res.setHeader('Surrogate-Control', 'no-store')
  }

  // HTTPS enforcement in production
  if (
    config.NODE_ENV === 'production' &&
    req.header('x-forwarded-proto') !== 'https'
  ) {
    return res.redirect(301, `https://${req.header('host')}${req.url}`)
  }

  next()
})

// CORS configuration with centralized security settings
app.use(
  cors({
    ...securityMiddleware.cors,
    exposedHeaders: [
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
    ],
    maxAge: 86400, // 24 hours
    optionsSuccessStatus: 200, // For legacy browser support
  })
)

// Body parsing middleware
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// Rate limiting
app.use('/api', apiLimiter)

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    environment: config.NODE_ENV,
  })
})

// Import routes
import adminRoutes from './routes/admin'
import authRoutes from './routes/auth'
import healthRoutes from './routes/health'
import lyricsRoutes from './routes/lyrics'
import monitoringRoutes from './routes/monitoring'
import securityRoutes from './routes/security'
import songRoutes from './routes/songs'
import userRoutes from './routes/users'

// API routes
app.use('/api/auth', authRoutes)
app.use('/api/songs', songRoutes)
app.use('/api/lyrics', lyricsRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/users', userRoutes)
app.use('/api/health', healthRoutes)
app.use('/api/monitoring', monitoringRoutes)
app.use('/api/security', securityRoutes)

// Legacy search route for backward compatibility
import { searchSongs } from './controllers/songController'
app.get('/api/search', searchSongs)

app.get('/api', (_req, res) => {
  res.json({
    success: true,
    message: 'Srujana Online API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      songs: '/api/songs',
      lyrics: '/api/lyrics',
      admin: '/api/admin',
      users: '/api/users',
      health: '/api/health',
      monitoring: '/api/monitoring',
      security: '/api/security',
    },
  })
})

// 404 handler
app.use(notFoundHandler)

// Global error handler
app.use(errorHandler)

export default app
