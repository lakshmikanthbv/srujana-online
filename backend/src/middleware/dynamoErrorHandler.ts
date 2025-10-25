import { NextFunction, Request, Response } from 'express'
import { DynamoDBUserError } from '../services/DynamoDBErrorHandler'

/**
 * Middleware to handle DynamoDB user-friendly errors
 */
export const handleDynamoDBErrors = (
  error: Error,
  _req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Check if it's a DynamoDB user error
  if (error instanceof DynamoDBUserError) {
    const statusCode = getStatusCodeFromErrorCode(error.code)
    
    res.status(statusCode).json({
      success: false,
      error: {
        message: error.message,
        code: error.code,
        severity: error.severity,
        userAction: error.userAction,
        recoverable: error.recoverable,
        timestamp: new Date().toISOString()
      },
      // Include technical details only in development
      ...(process.env.NODE_ENV === 'development' && {
        technicalDetails: error.technicalDetails,
        originalError: error.originalError.message
      })
    })
    return
  }

  // Pass to next error handler if not a DynamoDB user error
  next(error)
}

/**
 * Map error codes to HTTP status codes
 */
function getStatusCodeFromErrorCode(errorCode: string): number {
  switch (errorCode) {
    case 'RESOURCE_NOT_FOUND':
      return 404
    
    case 'CONFLICT':
      return 409
    
    case 'VALIDATION_ERROR':
      return 400
    
    case 'RATE_LIMIT':
    case 'THROTTLED':
    case 'REQUEST_LIMIT':
      return 429
    
    case 'SIZE_LIMIT':
      return 413
    
    case 'NETWORK_ERROR':
      return 503
    
    case 'SERVICE_UNAVAILABLE':
      return 503
    
    case 'INTERNAL_ERROR':
    case 'CRITICAL':
      return 500
    
    case 'UNKNOWN_ERROR':
    default:
      return 500
  }
}

/**
 * Async wrapper that catches DynamoDB errors and converts them to user-friendly responses
 */
export const handleDynamoDBOperation = <T extends any[], R>(
  operation: (...args: T) => Promise<R>
) => {
  return async (...args: T): Promise<R> => {
    try {
      return await operation(...args)
    } catch (error) {
      if (error instanceof DynamoDBUserError) {
        // Re-throw as is - will be caught by handleDynamoDBErrors middleware
        throw error
      }
      
      // Convert other errors to generic user-friendly errors
      throw new DynamoDBUserError(
        'An unexpected error occurred. Please try again.',
        'UNKNOWN_ERROR',
        'medium',
        error as Error,
        'Please try again or contact support if the problem persists.'
      )
    }
  }
}

/**
 * Express route wrapper for DynamoDB operations
 */
export const dynamoDBAsyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch((error) => {
      // Handle DynamoDB errors specifically
      if (error instanceof DynamoDBUserError) {
        handleDynamoDBErrors(error, req, res, next)
      } else {
        // Pass other errors to the general error handler
        next(error)
      }
    })
  }
}

export default handleDynamoDBErrors