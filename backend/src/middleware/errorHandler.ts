import { NextFunction, Request, Response } from 'express'
import { errorTracker } from '../utils/errorTracker'
import { logError, logWarn } from '../utils/logger'

export interface ApiError extends Error {
  statusCode?: number
  code?: string
}

export class AppError extends Error implements ApiError {
  public statusCode: number
  public code: string
  public isOperational: boolean

  constructor(
    message: string,
    statusCode: number,
    code: string = 'GENERIC_ERROR'
  ) {
    super(message)
    this.statusCode = statusCode
    this.code = code
    this.isOperational = true

    Error.captureStackTrace(this, this.constructor)
  }
}

export const errorHandler = (
  error: ApiError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = error.statusCode || 500
  let message = error.message || 'Internal Server Error'
  let code = error.code || 'INTERNAL_ERROR'

  // Handle specific error types
  if (error.name === 'ValidationError') {
    statusCode = 400
    code = 'VALIDATION_ERROR'
    message = 'Invalid input data'
  } else if (error.name === 'CastError') {
    statusCode = 400
    code = 'INVALID_ID'
    message = 'Invalid ID format'
  } else if (
    error.name === 'MongoServerError' &&
    (error as any).code === 11000
  ) {
    statusCode = 400
    code = 'DUPLICATE_FIELD'
    message = 'Duplicate field value'
  } else if (error.name === 'JsonWebTokenError') {
    statusCode = 401
    code = 'INVALID_TOKEN'
    message = 'Invalid authentication token'
  } else if (error.name === 'TokenExpiredError') {
    statusCode = 401
    code = 'TOKEN_EXPIRED'
    message = 'Authentication token has expired'
  }

  // Log error with structured logging
  logError('API Error occurred', error, {
    statusCode,
    code,
    endpoint: (_req as any).originalUrl,
    method: (_req as any).method,
    requestId: (_req as any).performance?.requestId,
    userId: (_req as any).user?.id,
    userAgent: (_req as any).get('User-Agent'),
    ip: (_req as any).ip,
  })

  // Track error for monitoring and alerting
  errorTracker
    .trackError(error, {
      endpoint: (_req as any).originalUrl,
      method: (_req as any).method,
      statusCode,
      userId: (_req as any).user?.id,
      requestId: (_req as any).performance?.requestId,
      duration: (_req as any).performance?.startTime
        ? Date.now() - (_req as any).performance.startTime
        : undefined,
    })
    .catch(trackingError => {
      logError('Failed to track error', trackingError)
    })

  // Send error response
  res.status(statusCode).json({
    success: false,
    error: {
      message,
      code,
      ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
    },
  })
}

export const notFoundHandler = (req: Request, res: Response): void => {
  logWarn('Route not found', {
    endpoint: req.originalUrl,
    method: req.method,
    userAgent: req.get('User-Agent'),
    ip: req.ip,
  })

  res.status(404).json({
    success: false,
    error: {
      message: `Route ${req.originalUrl} not found`,
      code: 'NOT_FOUND',
    },
  })
}

export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
