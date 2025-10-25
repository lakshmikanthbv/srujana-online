import { NextFunction, Response } from 'express'
import { AppError, asyncHandler } from '../middleware/errorHandler'
import { connectDynamoDB } from '../services/DynamoDBService'
import { dynamoDBUserService } from '../services/DynamoDBUserService'
import { AuthenticatedRequest } from '../types'
import { extractTokenFromHeader, verifyToken } from '../utils/jwt'

export const authenticate = asyncHandler(
  async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    // Extract token from Authorization header
    const token = extractTokenFromHeader(req.headers.authorization)

    if (!token) {
      throw new AppError('Access token is required', 401, 'TOKEN_REQUIRED')
    }

    try {
      // Verify token
      const decoded = verifyToken(token)

      // Ensure DynamoDB connection
      await connectDynamoDB()

      // Check if user still exists
      const user = await dynamoDBUserService.getUser(decoded.id)
      if (!user) {
        throw new AppError('User no longer exists', 401, 'USER_NOT_FOUND')
      }

      // Add user info to request
      req.user = {
        id: decoded.id,
        email: decoded.email,
        role: decoded.role,
      }

      next()
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === 'TOKEN_EXPIRED') {
          throw new AppError(
            'Authentication token has expired',
            401,
            'TOKEN_EXPIRED'
          )
        } else if (error.message === 'INVALID_TOKEN') {
          throw new AppError(
            'Invalid authentication token',
            401,
            'INVALID_TOKEN'
          )
        }
      }
      throw new AppError('Authentication failed', 401, 'AUTH_FAILED')
    }
  }
)

export const authorize = (...roles: string[]) => {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      throw new AppError('Authentication required', 401, 'AUTH_REQUIRED')
    }

    if (!roles.includes(req.user.role)) {
      throw new AppError(
        'Insufficient permissions',
        403,
        'INSUFFICIENT_PERMISSIONS'
      )
    }

    next()
  }
}

export const requireAdmin = authorize('admin')

export const requireStudent = authorize('student', 'admin')

// Optional authentication - doesn't throw error if no token
export const optionalAuth = asyncHandler(
  async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    const token = extractTokenFromHeader(req.headers.authorization)

    if (!token) {
      return next()
    }

    try {
      const decoded = verifyToken(token)
      
      // Ensure DynamoDB connection
      await connectDynamoDB()
      
      const user = await dynamoDBUserService.getUser(decoded.id)

      if (user) {
        req.user = {
          id: decoded.id,
          email: decoded.email,
          role: decoded.role,
        }
      }
    } catch (error) {
      // Silently ignore authentication errors for optional auth
    }

    next()
  }
)
