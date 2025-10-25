import { Response } from 'express'
import { dynamoDBSearchService } from '../services/DynamoDBSearchService'
import { connectDynamoDB } from '../services/DynamoDBService'
import { dynamoDBSongService } from '../services/DynamoDBSongService'
import { dynamoDBUserService } from '../services/DynamoDBUserService'
import { fileUploadService } from '../services/FileUploadService'
import {
    ApiResponse,
    AuthenticatedRequest,
} from '../types'

/**
 * Get admin dashboard statistics
 * GET /api/admin/statistics
 */
export const getAdminStatistics = async (
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    // Get statistics from DynamoDB services
    const totalSongs = await dynamoDBSongService.getTotalSongsCount()
    const activeSongs = await dynamoDBSongService.getActiveSongsCount()
    const categoryStats = await dynamoDBSongService.getCategoryStats()
    
    // Get user statistics from DynamoDB user service
    const userStats = await dynamoDBUserService.getUserStats()

    // Transform category stats to match expected format
    const formattedCategoryStats = categoryStats.map(stat => ({
      category: stat.category,
      count: stat.songCount || 0, // Use songCount property from CategoryStats
    }))

    const response: ApiResponse<{
      totalSongs: number
      activeSongs: number
      totalUsers: number
      categoryStats: Array<{ category: string; count: number }>
      lastUpdated: Date
    }> = {
      success: true,
      data: {
        totalSongs,
        activeSongs,
        totalUsers: userStats.totalUsers,
        categoryStats: formattedCategoryStats,
        lastUpdated: new Date(),
      },
    }

    res.json(response)
  } catch (error) {
    console.error('Get admin statistics error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to retrieve admin statistics.',
        code: 'FETCH_FAILED',
      },
    })
  }
}

/**
 * Upload song with files (admin only)
 * POST /api/admin/songs/upload
 */
export const uploadSong = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const {
      title,
      titleKannada,
      category,
      description,
      tags,
      youtubeUrl,
    } = req.body

    const files = req.files as {
      [fieldname: string]: Express.Multer.File[]
    }

    // Validate required fields
    if (!title || !category) {
      res.status(400).json({
        success: false,
        error: {
          message: 'Title and category are required.',
          code: 'MISSING_REQUIRED_FIELDS',
        },
      })
      return
    }

    // Process tags
    let processedTags: string[] = []
    if (tags) {
      if (Array.isArray(tags)) {
        processedTags = tags.filter((tag: string) => tag.trim().length > 0)
      } else if (typeof tags === 'string') {
        processedTags = tags
          .split(',')
          .map((tag: string) => tag.trim())
          .filter(tag => tag.length > 0)
      }
    }

    // Validate content requirement - at least one content type required
    const hasFiles = files && (files.songFile || files.lyricsFile)
    const hasYouTubeUrl = youtubeUrl && youtubeUrl.trim().length > 0

    if (!hasFiles && !hasYouTubeUrl) {
      res.status(400).json({
        success: false,
        error: {
          message: 'At least one content type is required: song file, lyrics file, or YouTube URL',
          code: 'CONTENT_REQUIRED',
        },
      })
      return
    }

    try {
      // Create the song document first
      const songData = {
        title,
        titleKannada: titleKannada || undefined,
        category,
        description: description || undefined,
        tags: processedTags,
        youtubeUrl: hasYouTubeUrl ? youtubeUrl : undefined,
        status: 'published' as const, // Use 'published' instead of 'active'
      }

      const song = await dynamoDBSongService.createSong(songData, req.user?.id)
      const songId = song._id

      // Upload files if provided
      const uploadResults: any = {}
      const uploadErrors: string[] = []

      try {
        // Upload song file
        if (files?.songFile && files.songFile[0]) {
          const songFileResult = await fileUploadService.uploadSongFile(
            files.songFile[0],
            songId
          )
          if (songFileResult.success) {
            await dynamoDBSongService.updateSong(songId, {
              songFileUrl: songFileResult.url,
              songFileMetadata: songFileResult.metadata,
            })
            uploadResults.songFile = songFileResult
          } else {
            uploadErrors.push(`Song file upload failed: ${songFileResult.error}`)
          }
        }

        // Upload lyrics file
        if (files?.lyricsFile && files.lyricsFile[0]) {
          const lyricsFileResult = await fileUploadService.uploadLyricsFile(
            files.lyricsFile[0],
            songId
          )
          if (lyricsFileResult.success) {
            await dynamoDBSongService.updateSong(songId, {
              lyricsFileUrl: lyricsFileResult.url,
              lyricsFileMetadata: lyricsFileResult.metadata,
            })
            uploadResults.lyricsFile = lyricsFileResult
          } else {
            uploadErrors.push(
              `Lyrics file upload failed: ${lyricsFileResult.error}`
            )
          }
        }

        // Upload thumbnail file
        if (files?.thumbnailFile && files.thumbnailFile[0]) {
          const thumbnailFileResult = await fileUploadService.uploadThumbnailFile(
            files.thumbnailFile[0],
            songId
          )
          if (thumbnailFileResult.success) {
            await dynamoDBSongService.updateSong(songId, {
              thumbnailUrl: thumbnailFileResult.url,
              thumbnailFileMetadata: thumbnailFileResult.metadata,
            })
            uploadResults.thumbnailFile = thumbnailFileResult
          } else {
            uploadErrors.push(
              `Thumbnail file upload failed: ${thumbnailFileResult.error}`
            )
          }
        }

        // Get updated song
        const updatedSong = await dynamoDBSongService.getSong(songId)

        // Check if we have any content after uploads
        const finalHasContent = !!(
          updatedSong?.songFileUrl ||
          updatedSong?.youtubeUrl ||
          updatedSong?.lyricsFileUrl
        )
        if (!finalHasContent) {
          // If all uploads failed and no YouTube URL, delete the song and return error
          await dynamoDBSongService.deleteSong(songId)
          res.status(400).json({
            success: false,
            error: {
              message: `Song creation failed: ${uploadErrors.join(', ')}`,
              code: 'UPLOAD_FAILED',
            },
          })
          return
        }

        // Prepare response
        const response: ApiResponse = {
          success: true,
          data: {
            song: updatedSong,
            uploadResults,
            uploadErrors: uploadErrors.length > 0 ? uploadErrors : undefined,
          },
          message:
            uploadErrors.length > 0
              ? 'Song created with some upload warnings'
              : 'Song created successfully',
        }

        res.status(201).json(response)
      } catch (uploadError) {
        // If there's an error during upload, clean up the created song
        await dynamoDBSongService.deleteSong(songId)
        throw uploadError
      }
    } catch (error: any) {
      console.error('Song upload error:', error)
      res.status(500).json({
        success: false,
        error: {
          message: `Failed to upload song: ${error.message}`,
          code: 'SONG_UPLOAD_ERROR',
        },
      })
    }
  } catch (error) {
    console.error('Upload song error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to upload song.',
        code: 'UPLOAD_FAILED',
      },
    })
  }
}

/**
 * Get all songs for admin management
 * GET /api/admin/songs
 */
export const getAdminSongs = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const page = parseInt(req.query.page as string) || 1
    const limit = parseInt(req.query.limit as string) || 20
    const category = req.query.category as string
    const search = req.query.search as string
    const status = req.query.status as string
    const lastEvaluatedKey = req.query.lastEvaluatedKey as string

    // Parse lastEvaluatedKey if provided (for DynamoDB pagination)
    let exclusiveStartKey: any = undefined
    if (lastEvaluatedKey) {
      try {
        exclusiveStartKey = JSON.parse(Buffer.from(lastEvaluatedKey, 'base64').toString())
      } catch (error) {
        console.warn('Invalid lastEvaluatedKey provided:', error)
      }
    }

    try {
      let result

      if (search) {
        // Use admin search service for text-based queries (includes inactive songs)
        result = await dynamoDBSearchService.adminSearchByText({
          searchTerm: search.trim(),
          category: category && category !== 'All Categories' ? category as any : undefined,
          limit,
          exclusiveStartKey,
          sortOrder: 'desc',
          includeInactive: true, // Admin can search inactive songs
        })
      } else {
        // List songs with admin filters (including inactive songs)
        result = await dynamoDBSongService.listSongs({
          limit,
          exclusiveStartKey,
          category: category && category !== 'All Categories' ? category as any : undefined,
          status: status as any,
          isActive: undefined, // Admin can see all songs regardless of active status
          sortOrder: 'desc',
        })
      }

      // Get category stats for admin interface
      const categoryStats = await dynamoDBSongService.getCategoryStats()

      // Encode lastEvaluatedKey for next page if available
      let nextPageToken: string | undefined = undefined
      if (result.lastEvaluatedKey) {
        nextPageToken = Buffer.from(JSON.stringify(result.lastEvaluatedKey)).toString('base64')
      }

      const response: ApiResponse = {
        success: true,
        data: {
          songs: result.items,
          pagination: {
            currentPage: page,
            itemsPerPage: limit,
            totalItems: result.totalCount || result.items.length,
            hasNextPage: result.hasMore,
            hasPrevPage: page > 1,
            nextPageToken,
            lastEvaluatedKey: result.lastEvaluatedKey,
          },
          categories: categoryStats.map(stat => ({
            category: stat.category,
            count: stat.songCount || 0,
          })),
        },
      }

      res.json(response)
    } catch (error: any) {
      console.error('Get admin songs error:', error)
      res.status(500).json({
        success: false,
        error: {
          message: `Failed to retrieve songs: ${error.message}`,
          code: 'FETCH_FAILED',
        },
      })
    }
  } catch (error) {
    console.error('Get admin songs error:', error)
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
 * Update song (admin only)
 * PUT /api/admin/songs/:songId
 */
export const updateSong = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { songId } = req.params
    const updateData = req.body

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

    // Get existing song
    const existingSong = await dynamoDBSongService.getSong(songId)
    if (!existingSong) {
      res.status(404).json({
        success: false,
        error: {
          message: 'Song not found.',
          code: 'NOT_FOUND',
        },
      })
      return
    }

    // Update song
    const updatedSong = await dynamoDBSongService.updateSong(songId, updateData)

    const response: ApiResponse = {
      success: true,
      data: {
        song: updatedSong,
      },
      message: 'Song updated successfully.',
    }

    res.json(response)
  } catch (error) {
    console.error('Update song error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to update song.',
        code: 'UPDATE_FAILED',
      },
    })
  }
}

/**
 * Delete song (admin only)
 * DELETE /api/admin/songs/:songId
 */
export const deleteSong = async (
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

    // Get existing song to check for files to delete
    const existingSong = await dynamoDBSongService.getSong(songId)
    if (!existingSong) {
      res.status(404).json({
        success: false,
        error: {
          message: 'Song not found.',
          code: 'NOT_FOUND',
        },
      })
      return
    }

    // Delete associated files from S3
    const filesToDelete: string[] = []
    if (existingSong.songFileMetadata?.key) {
      filesToDelete.push(existingSong.songFileMetadata.key)
    }
    if (existingSong.lyricsFileMetadata?.key) {
      filesToDelete.push(existingSong.lyricsFileMetadata.key)
    }
    if (existingSong.thumbnailFileMetadata?.key) {
      filesToDelete.push(existingSong.thumbnailFileMetadata.key)
    }

    // Delete files from S3
    for (const fileKey of filesToDelete) {
      try {
        await fileUploadService.deleteFile(fileKey)
      } catch (s3Error) {
        console.error(`Error deleting file ${fileKey} from S3:`, s3Error)
        // Continue with deletion even if S3 cleanup fails
      }
    }

    // Delete song from DynamoDB
    await dynamoDBSongService.deleteSong(songId)

    const response: ApiResponse = {
      success: true,
      message: 'Song deleted successfully.',
    }

    res.json(response)
  } catch (error) {
    console.error('Delete song error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to delete song.',
        code: 'DELETE_FAILED',
      },
    })
  }
}

/**
 * Refresh category statistics (admin only)
 * POST /api/admin/categories/refresh
 */
export const refreshCategoryStats = async (
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    // Refresh category statistics
    const categoryStats = await dynamoDBSongService.refreshCategoryStats()

    const response: ApiResponse = {
      success: true,
      data: {
        categoryStats: categoryStats.map(stat => ({
          category: stat.category,
          count: stat.songCount,
        })),
        refreshedAt: new Date(),
      },
      message: 'Category statistics refreshed successfully.',
    }

    res.json(response)
  } catch (error) {
    console.error('Refresh category stats error:', error)
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to refresh category statistics.',
        code: 'REFRESH_FAILED',
      },
    })
  }
}
