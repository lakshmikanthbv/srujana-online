import { Request, Response } from 'express'
import { AppError, asyncHandler } from '../middleware/errorHandler'
import { connectDynamoDB } from '../services/DynamoDBService'
import { dynamoDBUserService } from '../services/DynamoDBUserService'
import { ApiResponse, LoginCredentials, RegisterData } from '../types'
import { generateToken } from '../utils/jwt'

export const register = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { name, email, password }: RegisterData = req.body

    try {
      // Create new user using DynamoDB service
      const user = await dynamoDBUserService.createUser({
        name,
        email,
        password,
        role: 'student', // Default role
      })

      // Generate JWT token
      const token = generateToken({
        id: user._id,
        email: user.email,
        role: user.role,
      })

      // Send response
      const response: ApiResponse = {
        success: true,
        data: {
          user: {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            favorites: user.favorites,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          },
          token,
        },
        message: 'User registered successfully',
      }

      res.status(201).json(response)
    } catch (error: any) {
      if (error.message.includes('already exists')) {
        throw new AppError(
          'User with this email already exists',
          400,
          'USER_EXISTS'
        )
      }
      throw new AppError(
        `Registration failed: ${error.message}`,
        500,
        'REGISTRATION_ERROR'
      )
    }
  }
)

export const login = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { email, password }: LoginCredentials = req.body

    try {
      // Authenticate user using DynamoDB service
      const user = await dynamoDBUserService.authenticateUser(email, password)
      
      if (!user) {
        throw new AppError(
          'Invalid email or password',
          401,
          'INVALID_CREDENTIALS'
        )
      }

      // Generate JWT token
      const token = generateToken({
        id: user._id,
        email: user.email,
        role: user.role,
      })

      // Send response
      const response: ApiResponse = {
        success: true,
        data: {
          user: {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            favorites: user.favorites,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          },
          token,
        },
        message: 'Login successful',
      }

      res.status(200).json(response)
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error
      }
      throw new AppError(
        'Authentication failed',
        401,
        'AUTHENTICATION_ERROR'
      )
    }
  }
)
