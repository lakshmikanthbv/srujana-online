import { Request, Response } from 'express'
import { connectDynamoDB } from '../services/DynamoDBService'
import { dynamoDBSongService } from '../services/DynamoDBSongService'
import { fileUploadService } from '../services/FileUploadService'
import {
    ApiResponse,
    AuthenticatedRequest,
    ISong,
} from '../types'



/**
 * Upload lyrics file to existing song (admin only)
 * POST /api/lyrics/upload/:songId
 */
export const uploadLyricsToSong = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { songId } = req.params

    if (!songId) {
      res.status(400).json({
        success: false,
        error: {
          message: 'Song ID is required.',
          code: 'MISSING_SONG_ID',
        },
      })
      return
    }

    if (!req.file) {
      res.status(400).json({
        success: false,
        error: {
          message: 'No file uploaded. Please select a lyrics image file.',
          code: 'NO_FILE',
        },
      })
      return
    }

    // Check if song exists
    const existingSong = await dynamoDBSongService.getSong(songId)
    if (!existingSong) {
      res.status(404).json({
        success: false,
        error: {
          message: 'Song not found.',
          code: 'SONG_NOT_FOUND',
        },
      })
      return
    }

    // Upload lyrics file
    const lyricsFileResult = await fileUploadService.uploadLyricsFile(
      req.file,
      songId
    )

    if (!lyricsFileResult.success) {
      res.status(400).json({
        success: false,
        error: {
          message: lyricsFileResult.error || 'Failed to upload lyrics file.',
          code: 'UPLOAD_FAILED',
        },
      })
      return
    }

    // Update song with lyrics file
    const updatedSong = await dynamoDBSongService.updateSong(songId, {
      lyricsFileUrl: lyricsFileResult.url,
      lyricsFileMetadata: lyricsFileResult.metadata,
    })

    const response: ApiResponse = {
      success: true,
      data: {
        song: updatedSong,
        uploadResult: lyricsFileResult,
      },
      message: 'Lyrics uploaded successfully.',
    }

    res.status(201).json(response)
  } catch (error) {
    console.error('Upload lyrics error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to upload lyrics. Please try again.',
        code: 'UPLOAD_FAILED',
      },
    })
  }
}

/**
 * Get user's uploaded songs
 * GET /api/lyrics/my-songs
 */
export const getMySongs = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const userId = req.user!.id
    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 20

    // Get songs uploaded by the user
    const result = await dynamoDBSongService.getSongsByUser(userId, {
      limit,
    })

    const response: ApiResponse = {
      success: true,
      data: {
        songs: result.items,
        pagination: {
          page,
          limit,
          total: result.totalCount || 0,
          pages: Math.ceil((result.totalCount || 0) / limit),
          hasMore: result.hasMore,
        },
      },
    }

    res.json(response)
  } catch (error) {
    console.error('Get my songs error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to retrieve songs.',
        code: 'FETCH_FAILED',
      },
    })
  }
}

/**
 * Get lyrics for a specific song
 * GET /api/lyrics/song/:songId
 */
export const getSongLyrics = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { songId } = req.params

    if (!songId) {
      res.status(400).json({
        success: false,
        error: {
          message: 'Song ID is required.',
          code: 'MISSING_SONG_ID',
        },
      })
      return
    }

    // Get song from DynamoDB
    const song = await dynamoDBSongService.getSong(songId)

    if (!song) {
      res.status(404).json({
        success: false,
        error: {
          message: 'Song not found.',
          code: 'SONG_NOT_FOUND',
        },
      })
      return
    }

    const response: ApiResponse<{
      song: ISong
      lyricsFileUrl?: string
    }> = {
      success: true,
      data: {
        song: song as ISong,
        lyricsFileUrl: song.lyricsFileUrl,
      },
    }

    res.json(response)
  } catch (error) {
    console.error('Get song lyrics error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to retrieve song lyrics.',
        code: 'FETCH_FAILED',
      },
    })
  }
}

/**
 * Remove lyrics from a song (admin only)
 * DELETE /api/lyrics/song/:songId
 */
export const removeLyricsFromSong = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { songId } = req.params
    const userRole = req.user!.role

    // Only admins can remove lyrics
    if (userRole !== 'admin') {
      res.status(403).json({
        success: false,
        error: {
          message: 'Only administrators can remove lyrics.',
          code: 'INSUFFICIENT_PERMISSIONS',
        },
      })
      return
    }

    // Get existing song
    const existingSong = await dynamoDBSongService.getSong(songId)
    if (!existingSong) {
      res.status(404).json({
        success: false,
        error: {
          message: 'Song not found.',
          code: 'SONG_NOT_FOUND',
        },
      })
      return
    }

    // Delete lyrics file from S3 if it exists
    if (existingSong.lyricsFileMetadata?.key) {
      try {
        await fileUploadService.deleteFile(existingSong.lyricsFileMetadata.key)
      } catch (s3Error) {
        console.error('Error deleting lyrics file from S3:', s3Error)
        // Continue with update even if S3 deletion fails
      }
    }

    // Update song to remove lyrics
    const updatedSong = await dynamoDBSongService.updateSong(songId, {
      lyricsFileUrl: undefined,
      lyricsFileMetadata: undefined,
    })

    const response: ApiResponse = {
      success: true,
      data: {
        song: updatedSong,
      },
      message: 'Lyrics removed successfully.',
    }

    res.json(response)
  } catch (error) {
    console.error('Remove lyrics error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to remove lyrics.',
        code: 'REMOVE_FAILED',
      },
    })
  }
}
