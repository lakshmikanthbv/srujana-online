import { Response } from 'express'
import { connectDynamoDB } from '../services/DynamoDBService'
import { dynamoDBSongService } from '../services/DynamoDBSongService'
import { dynamoDBUserService } from '../services/DynamoDBUserService'
import { AuthenticatedRequest } from '../types'

/**
 * Get user profile
 * GET /api/users/profile
 */
export const getUserProfile = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const userId = req.user?.id

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'User not authenticated',
          code: 'UNAUTHORIZED',
        },
      })
    }

    const user = await dynamoDBUserService.getUser(userId)

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND',
        },
      })
    }

    // Get favorite songs details
    let favoriteSongs: any[] = []
    if (user.favorites.length > 0) {
      favoriteSongs = await dynamoDBSongService.batchGetSongs(user.favorites)
    }

    return res.json({
      success: true,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        favorites: favoriteSongs.map((song: any) => ({
          _id: song._id,
          title: song.title,
          category: song.category,
        })),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    })
  } catch (error) {
    console.error('Error fetching user profile:', error)
    return res.status(500).json({
      success: false,
      error: {
        message: 'Failed to fetch user profile',
        code: 'INTERNAL_ERROR',
      },
    })
  }
}

/**
 * Update user profile
 * PUT /api/users/profile
 */
export const updateUserProfile = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const userId = req.user?.id
    const { name } = req.body

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'User not authenticated',
          code: 'UNAUTHORIZED',
        },
      })
    }

    // Validate input
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Name must be at least 2 characters long',
          code: 'VALIDATION_ERROR',
        },
      })
    }

    if (name.trim().length > 100) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Name cannot exceed 100 characters',
          code: 'VALIDATION_ERROR',
        },
      })
    }

    const user = await dynamoDBUserService.updateUser(userId, { name: name.trim() })

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND',
        },
      })
    }

    // Get favorite songs details
    let favoriteSongs: any[] = []
    if (user.favorites.length > 0) {
      favoriteSongs = await dynamoDBSongService.batchGetSongs(user.favorites)
    }

    return res.json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        favorites: favoriteSongs.map((song: any) => ({
          _id: song._id,
          title: song.title,
          category: song.category,
        })),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    })
  } catch (error) {
    console.error('Error updating user profile:', error)
    return res.status(500).json({
      success: false,
      error: {
        message: 'Failed to update user profile',
        code: 'INTERNAL_ERROR',
      },
    })
  }
}

/**
 * Get user favorites
 * GET /api/users/favorites
 */
export const getUserFavorites = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const userId = req.user?.id

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'User not authenticated',
          code: 'UNAUTHORIZED',
        },
      })
    }

    const user = await dynamoDBUserService.getUser(userId)

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND',
        },
      })
    }

    // Get favorite songs details
    let favorites: any[] = []
    if (user.favorites.length > 0) {
      const favoriteSongs = await dynamoDBSongService.batchGetSongs(user.favorites)
      // Filter only active songs
      favorites = favoriteSongs.filter((song: any) => song.isActive)
    }

    return res.json({
      success: true,
      data: {
        favorites,
        total: favorites.length,
      },
    })
  } catch (error) {
    console.error('Error fetching user favorites:', error)
    return res.status(500).json({
      success: false,
      error: {
        message: 'Failed to fetch favorites',
        code: 'INTERNAL_ERROR',
      },
    })
  }
}

/**
 * Add song to favorites
 * POST /api/users/favorites/:songId
 */
export const addToFavorites = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const userId = req.user?.id
    const { songId } = req.params

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'User not authenticated',
          code: 'UNAUTHORIZED',
        },
      })
    }

    // Validate songId format (DynamoDB uses UUID format)
    if (!songId || songId.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Invalid song ID format',
          code: 'VALIDATION_ERROR',
        },
      })
    }

    // Check if song exists and is active
    const song = await dynamoDBSongService.getSong(songId)
    if (!song || !song.isActive) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Song not found or inactive',
          code: 'SONG_NOT_FOUND',
        },
      })
    }

    // Add to favorites using DynamoDB service
    const updatedUser = await dynamoDBUserService.addToFavorites(userId, songId)

    return res.json({
      success: true,
      message: 'Song added to favorites',
      favorites: updatedUser.favorites,
    })
  } catch (error: any) {
    console.error('Error adding to favorites:', error)
    
    if (error.message.includes('User not found')) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND',
        },
      })
    }

    return res.status(500).json({
      success: false,
      error: {
        message: 'Failed to add song to favorites',
        code: 'INTERNAL_ERROR',
      },
    })
  }
}

/**
 * Remove song from favorites
 * DELETE /api/users/favorites/:songId
 */
export const removeFromFavorites = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const userId = req.user?.id
    const { songId } = req.params

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'User not authenticated',
          code: 'UNAUTHORIZED',
        },
      })
    }

    // Validate songId format
    if (!songId || songId.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Invalid song ID format',
          code: 'VALIDATION_ERROR',
        },
      })
    }

    // Remove from favorites using DynamoDB service
    const updatedUser = await dynamoDBUserService.removeFromFavorites(userId, songId)

    return res.json({
      success: true,
      message: 'Song removed from favorites',
      favorites: updatedUser.favorites,
    })
  } catch (error: any) {
    console.error('Error removing from favorites:', error)
    
    if (error.message.includes('User not found')) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND',
        },
      })
    }

    return res.status(500).json({
      success: false,
      error: {
        message: 'Failed to remove song from favorites',
        code: 'INTERNAL_ERROR',
      },
    })
  }
}
