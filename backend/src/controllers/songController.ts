import { Request, Response } from 'express'
import { AppError, asyncHandler } from '../middleware/errorHandler'
import { SongCategory, SongStatus } from '../services/DynamoDBModels'
import { dynamoDBSearchService } from '../services/DynamoDBSearchService'
import { connectDynamoDB } from '../services/DynamoDBService'
import { dynamoDBSongService } from '../services/DynamoDBSongService'
import { fileUploadService } from '../services/FileUploadService'
import { youTubeService } from '../services/YouTubeService'
import { ApiResponse, AuthenticatedRequest, SongQuery } from '../types'

export const getSongs = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const {
      category,
      search,
      page = 1,
      limit = 20,
      sortOrder = 'desc',
      lastEvaluatedKey,
    }: SongQuery & { lastEvaluatedKey?: string } = req.query

    // Calculate pagination - use DynamoDB's native pagination
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString()))) // Max 50 items per page
    
    // Parse lastEvaluatedKey if provided (for DynamoDB pagination)
    let exclusiveStartKey: any = undefined
    if (lastEvaluatedKey && typeof lastEvaluatedKey === 'string') {
      try {
        exclusiveStartKey = JSON.parse(Buffer.from(lastEvaluatedKey, 'base64').toString())
      } catch (error) {
        console.warn('Invalid lastEvaluatedKey provided:', error)
      }
    }

    try {
      let result

      if (search) {
        // Use search service for text-based queries with improved search
        result = await dynamoDBSearchService.searchByText({
          searchTerm: search.toString().trim(),
          category: category as SongCategory,
          limit: limitNum,
          exclusiveStartKey,
          sortOrder: sortOrder?.toString() === 'asc' ? 'asc' : 'desc',
        })
      } else if (category) {
        // Use category-based search for better performance
        // The search service will handle "All Categories" case internally
        result = await dynamoDBSearchService.searchByCategory(
          category as SongCategory,
          {
            limit: limitNum,
            exclusiveStartKey,
            sortOrder: sortOrder?.toString() === 'asc' ? 'asc' : 'desc',
            isActive: true,
          }
        )
      } else {
        // List all songs
        result = await dynamoDBSongService.listSongs({
          limit: limitNum,
          exclusiveStartKey,
          sortOrder: sortOrder?.toString() === 'asc' ? 'asc' : 'desc',
          isActive: true,
        })
      }

      // Transform DynamoDB songs to match frontend expectations
      const songs = result.items.map((song: any) => {
        // Map enhanced categories to legacy categories for frontend compatibility
        const categoryMapping = {
          'Bhava Geete': 'Classical',
          'Tatva Geete': 'Classical', 
          'Others': 'Classical',
          'Janapada Geete': 'Folk',
          'Desha Bhakti Geete': 'Folk',
          'Devara Naama': 'Devotional'
        }

        const legacyCategory = categoryMapping[song.category as keyof typeof categoryMapping] || 'Classical'

        return {
          _id: song._id,
          title: song.title,
          titleKannada: song.titleKannada,
          artist: 'Srujana Sangeetha Samuha', // Default artist for enhanced songs
          category: legacyCategory,
          lyrics: song.description || '', // Map description to lyrics
          audioUrl: song.songFileUrl || song.youtubeUrl, // Use songFileUrl or YouTube URL as audioUrl
          duration: song.songFileMetadata?.duration || song.youtubeMetadata?.duration || 0,
          lyricsImages: {
            english: song.lyricsFileUrl, // Map lyricsFileUrl to english lyrics image
            kannada: song.lyricsImages?.kannada // Enhanced songs support separate language lyrics
          },
          isActive: song.isActive,
          createdAt: song.createdAt,
          updatedAt: song.updatedAt
        }
      })

      // Encode lastEvaluatedKey for next page if available
      let nextPageToken: string | undefined = undefined
      if (result.lastEvaluatedKey) {
        nextPageToken = Buffer.from(JSON.stringify(result.lastEvaluatedKey)).toString('base64')
      }

      // Calculate page number for backward compatibility (approximate)
      const pageNum = Math.max(1, parseInt(page.toString()))

      const response: ApiResponse = {
        success: true,
        data: {
          songs,
          pagination: {
            currentPage: pageNum,
            totalItems: result.totalCount || songs.length,
            itemsPerPage: limitNum,
            hasNextPage: result.hasMore,
            hasPrevPage: pageNum > 1,
            nextPageToken, // DynamoDB-style pagination token
            lastEvaluatedKey: result.lastEvaluatedKey, // Raw DynamoDB key for internal use
          },
        },
      }

      res.status(200).json(response)
    } catch (error: any) {
      throw new AppError(
        `Failed to fetch songs: ${error.message}`,
        500,
        'SONGS_FETCH_ERROR'
      )
    }
  }
)

export const getSongById = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { id } = req.params

    try {
      const rawSong = await dynamoDBSongService.getSong(id)
      if (!rawSong || !rawSong.isActive) {
        throw new AppError('Song not found', 404, 'SONG_NOT_FOUND')
      }

      // Transform enhanced song to match frontend expectations
      const categoryMapping = {
        'Bhava Geete': 'Classical',
        'Tatva Geete': 'Classical', 
        'Others': 'Classical',
        'Janapada Geete': 'Folk',
        'Desha Bhakti Geete': 'Folk',
        'Devara Naama': 'Devotional'
      }

      const legacyCategory = categoryMapping[rawSong.category as keyof typeof categoryMapping] || 'Classical'

      const song = {
        _id: rawSong._id,
        title: rawSong.title,
        titleKannada: rawSong.titleKannada,
        artist: 'Srujana Sangeetha Samuha', // Default artist for enhanced songs
        category: legacyCategory,
        lyrics: rawSong.description || '', // Map description to lyrics
        audioUrl: rawSong.songFileUrl || rawSong.youtubeUrl, // Use songFileUrl or YouTube URL as audioUrl
        duration: rawSong.songFileMetadata?.duration || rawSong.youtubeMetadata?.duration || 0,
        lyricsImages: {
          english: rawSong.lyricsFileUrl, // Map lyricsFileUrl to english lyrics image
          kannada: rawSong.lyricsImages?.kannada // Enhanced songs support separate language lyrics
        },
        isActive: rawSong.isActive,
        createdAt: rawSong.createdAt,
        updatedAt: rawSong.updatedAt
      }

      const response: ApiResponse = {
        success: true,
        data: { song },
      }

      res.status(200).json(response)
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error
      }
      throw new AppError(
        `Failed to fetch song: ${error.message}`,
        500,
        'SONG_FETCH_ERROR'
      )
    }
  }
)

export const getSongsByCategory = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { category } = req.params
    const { page = 1, limit = 20 } = req.query

    // Category mapping for backward compatibility
    const categoryMapping = {
      Classical: ['Bhava Geete', 'Tatva Geete', 'Others'],
      Folk: ['Janapada Geete', 'Desha Bhakti Geete'],
      Devotional: ['Devara Naama'],
    }

    // Validate category - accept both legacy and enhanced categories
    const validEnhancedCategories = [
      'Bhava Geete',
      'Janapada Geete',
      'Devara Naama',
      'Tatva Geete',
      'Desha Bhakti Geete',
      'Others',
    ]
    const validLegacyCategories = Object.keys(categoryMapping)

    if (
      !validEnhancedCategories.includes(category) &&
      !validLegacyCategories.includes(category)
    ) {
      throw new AppError('Invalid category', 400, 'INVALID_CATEGORY')
    }

    // Calculate pagination
    const pageNum = Math.max(1, parseInt(page.toString()))
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())))

    try {
      let result

      if (categoryMapping[category as keyof typeof categoryMapping]) {
        // Legacy category - need to search multiple enhanced categories
        // For now, use the first mapped category (can be enhanced later for multiple)
        const enhancedCategories = categoryMapping[category as keyof typeof categoryMapping]
        result = await dynamoDBSearchService.searchByCategory(
          enhancedCategories[0] as SongCategory,
          {
            limit: limitNum,
            sortOrder: 'desc',
            isActive: true,
          }
        )
      } else {
        // Enhanced category - direct match
        result = await dynamoDBSearchService.searchByCategory(
          category as SongCategory,
          {
            limit: limitNum,
            sortOrder: 'desc',
            isActive: true,
          }
        )
      }

      // Transform songs to match frontend expectations
      const songs = result.items.map((song: any) => {
        const categoryMapping = {
          'Bhava Geete': 'Classical',
          'Tatva Geete': 'Classical', 
          'Others': 'Classical',
          'Janapada Geete': 'Folk',
          'Desha Bhakti Geete': 'Folk',
          'Devara Naama': 'Devotional'
        }

        const legacyCategory = categoryMapping[song.category as keyof typeof categoryMapping] || 'Classical'

        return {
          _id: song._id,
          title: song.title,
          titleKannada: song.titleKannada,
          artist: 'Srujana Sangeetha Samuha',
          category: legacyCategory,
          lyrics: song.description || '',
          audioUrl: song.songFileUrl || song.youtubeUrl,
          duration: song.songFileMetadata?.duration || song.youtubeMetadata?.duration || 0,
          lyricsImages: {
            english: song.lyricsFileUrl,
            kannada: song.lyricsImages?.kannada
          },
          isActive: song.isActive,
          createdAt: song.createdAt,
          updatedAt: song.updatedAt
        }
      })

      // Calculate pagination info
      const totalPages = result.totalCount ? Math.ceil(result.totalCount / limitNum) : 1
      const hasNextPage = result.hasMore
      const hasPrevPage = pageNum > 1

      const response: ApiResponse = {
        success: true,
        data: {
          songs,
          category,
          pagination: {
            currentPage: pageNum,
            totalPages,
            totalItems: result.totalCount || songs.length,
            itemsPerPage: limitNum,
            hasNextPage,
            hasPrevPage,
          },
        },
      }

      res.status(200).json(response)
    } catch (error: any) {
      throw new AppError(
        `Failed to fetch songs by category: ${error.message}`,
        500,
        'CATEGORY_SONGS_FETCH_ERROR'
      )
    }
  }
)

// Search analytics endpoint (admin only)
export const getSearchAnalytics = asyncHandler(
  async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    const analytics = dynamoDBSearchService.getSearchAnalytics()
    
    const response: ApiResponse = {
      success: true,
      data: {
        analytics,
        timestamp: new Date().toISOString(),
      },
    }

    res.status(200).json(response)
  }
)

export const searchSongs = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { 
      q: searchTerm, 
      page = 1, 
      limit = 20,
      category,
      lastEvaluatedKey 
    } = req.query

    if (!searchTerm || typeof searchTerm !== 'string') {
      throw new AppError('Search term is required', 400, 'SEARCH_TERM_REQUIRED')
    }

    // Validate search term length
    if (searchTerm.trim().length < 2) {
      throw new AppError('Search term must be at least 2 characters', 400, 'SEARCH_TERM_TOO_SHORT')
    }

    // Calculate pagination
    const pageNum = Math.max(1, parseInt(page.toString()))
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())))

    try {
      // Parse lastEvaluatedKey if provided
      let exclusiveStartKey: any = undefined
      if (lastEvaluatedKey && typeof lastEvaluatedKey === 'string') {
        try {
          exclusiveStartKey = JSON.parse(lastEvaluatedKey)
        } catch (e) {
          // Invalid lastEvaluatedKey, ignore it
        }
      }

      // Use DynamoDB search service with improved search
      const result = await dynamoDBSearchService.searchByText({
        searchTerm: searchTerm.toString().trim(),
        category: category as SongCategory,
        limit: limitNum,
        exclusiveStartKey,
        sortOrder: 'desc',
      })

      // Transform enhanced songs to match frontend expectations
      const categoryMapping = {
        'Bhava Geete': 'Classical',
        'Tatva Geete': 'Classical', 
        'Others': 'Classical',
        'Janapada Geete': 'Folk',
        'Desha Bhakti Geete': 'Folk',
        'Devara Naama': 'Devotional'
      }

      const songs = result.items.map((song: any) => {
        const legacyCategory = categoryMapping[song.category as keyof typeof categoryMapping] || 'Classical'

        return {
          _id: song._id,
          title: song.title,
          titleKannada: song.titleKannada,
          artist: 'Srujana Sangeetha Samuha', // Default artist for enhanced songs
          category: legacyCategory,
          lyrics: song.description || '', // Map description to lyrics
          audioUrl: song.songFileUrl || song.youtubeUrl, // Use songFileUrl or YouTube URL as audioUrl
          duration: song.songFileMetadata?.duration || song.youtubeMetadata?.duration || 0,
          lyricsImages: {
            english: song.lyricsFileUrl, // Map lyricsFileUrl to english lyrics image
            kannada: song.lyricsImages?.kannada // Enhanced songs support separate language lyrics
          },
          isActive: song.isActive,
          createdAt: song.createdAt,
          updatedAt: song.updatedAt
        }
      })

      // Calculate pagination info
      const totalPages = result.totalCount ? Math.ceil(result.totalCount / limitNum) : 1
      const hasNextPage = result.hasMore
      const hasPrevPage = pageNum > 1

      const response: ApiResponse = {
        success: true,
        data: {
          songs,
          searchTerm: searchTerm.toString().trim(),
          category: category || null,
          pagination: {
            currentPage: pageNum,
            totalPages,
            totalItems: result.totalCount || songs.length,
            itemsPerPage: limitNum,
            hasNextPage,
            hasPrevPage,
            lastEvaluatedKey: result.lastEvaluatedKey ? JSON.stringify(result.lastEvaluatedKey) : null,
          },
        },
      }

      res.status(200).json(response)
    } catch (error: any) {
      throw new AppError(
        `Search failed: ${error.message}`,
        500,
        'SEARCH_ERROR'
      )
    }
  }
)

// Admin-only endpoints (Legacy - for backward compatibility)
export const createSong = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const {
      title,
      category,
      description,
      tags,
      songFileUrl,
      youtubeUrl,
      lyricsFileUrl,
      thumbnailUrl,
      // Legacy fields for backward compatibility
      lyrics,
      audioUrl,
    } = req.body

    try {
      // Create new song with support for both new and legacy formats
      const songData = {
        title,
        category: category as SongCategory,
        description: description || lyrics, // Use description or fall back to lyrics
        tags: tags || [],
        songFileUrl: songFileUrl || audioUrl, // Use songFileUrl or fall back to audioUrl
        youtubeUrl,
        lyricsFileUrl,
        thumbnailUrl,
        status: 'active' as SongStatus,
      }

      const song = await dynamoDBSongService.createSong(songData, req.user?.id)

      const response: ApiResponse = {
        success: true,
        data: { song },
        message: 'Song created successfully',
      }

      res.status(201).json(response)
    } catch (error: any) {
      throw new AppError(
        `Failed to create song: ${error.message}`,
        500,
        'SONG_CREATE_ERROR'
      )
    }
  }
)

export const updateSong = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { id } = req.params
    const {
      title,
      category,
      description,
      tags,
      songFileUrl,
      youtubeUrl,
      lyricsFileUrl,
      thumbnailUrl,
      // Legacy fields for backward compatibility
      lyrics,
      audioUrl,
    } = req.body

    try {
      const updateData: any = {}
      if (title) updateData.title = title
      if (category) updateData.category = category as SongCategory
      if (description || lyrics) updateData.description = description || lyrics
      if (tags) updateData.tags = tags
      if (songFileUrl || audioUrl) updateData.songFileUrl = songFileUrl || audioUrl
      if (youtubeUrl) updateData.youtubeUrl = youtubeUrl
      if (lyricsFileUrl) updateData.lyricsFileUrl = lyricsFileUrl
      if (thumbnailUrl) updateData.thumbnailUrl = thumbnailUrl

      const song = await dynamoDBSongService.updateSong(id, updateData, req.user?.id)

      const response: ApiResponse = {
        success: true,
        data: { song },
        message: 'Song updated successfully',
      }

      res.status(200).json(response)
    } catch (error: any) {
      if (error.message.includes('not found')) {
        throw new AppError('Song not found', 404, 'SONG_NOT_FOUND')
      }
      throw new AppError(
        `Failed to update song: ${error.message}`,
        500,
        'SONG_UPDATE_ERROR'
      )
    }
  }
)

export const deleteSong = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { id } = req.params

    try {
      // Soft delete by setting isActive to false
      const song = await dynamoDBSongService.updateSong(id, { isActive: false }, req.user?.id)

      const response: ApiResponse = {
        success: true,
        data: { song },
        message: 'Song deactivated successfully',
      }

      res.status(200).json(response)
    } catch (error: any) {
      if (error.message.includes('not found')) {
        throw new AppError('Song not found', 404, 'SONG_NOT_FOUND')
      }
      throw new AppError(
        `Failed to delete song: ${error.message}`,
        500,
        'SONG_DELETE_ERROR'
      )
    }
  }
)

export const getAllSongsAdmin = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const {
      category,
      search,
      page = 1,
      limit = 20,
      includeInactive = false,
      lastEvaluatedKey,
    } = req.query

    // Calculate pagination - use DynamoDB's native pagination
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())))
    
    // Parse lastEvaluatedKey if provided (for DynamoDB pagination)
    let exclusiveStartKey: any = undefined
    if (lastEvaluatedKey && typeof lastEvaluatedKey === 'string') {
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
          searchTerm: search.toString().trim(),
          category: category as SongCategory,
          limit: limitNum,
          exclusiveStartKey,
          sortOrder: 'desc',
          includeInactive: includeInactive === 'true' || includeInactive === 'true',
        })
      } else {
        // List songs with admin filters
        result = await dynamoDBSongService.listSongs({
          limit: limitNum,
          exclusiveStartKey,
          category: category && category !== 'All Categories' ? category as SongCategory : undefined,
          isActive: includeInactive === 'true' ? undefined : true, // Admin can see inactive songs
          sortOrder: 'desc',
        })
      }

      // Encode lastEvaluatedKey for next page if available
      let nextPageToken: string | undefined = undefined
      if (result.lastEvaluatedKey) {
        nextPageToken = Buffer.from(JSON.stringify(result.lastEvaluatedKey)).toString('base64')
      }

      // Calculate page number for backward compatibility (approximate)
      const pageNum = Math.max(1, parseInt(page.toString()))

      const response: ApiResponse = {
        success: true,
        data: {
          songs: result.items,
          pagination: {
            currentPage: pageNum,
            totalItems: result.totalCount || result.items.length,
            itemsPerPage: limitNum,
            hasNextPage: result.hasMore,
            hasPrevPage: pageNum > 1,
            nextPageToken, // DynamoDB-style pagination token
            lastEvaluatedKey: result.lastEvaluatedKey, // Raw DynamoDB key for internal use
          },
        },
      }

      res.status(200).json(response)
    } catch (error: any) {
      throw new AppError(
        `Failed to fetch admin songs: ${error.message}`,
        500,
        'ADMIN_SONGS_FETCH_ERROR'
      )
    }
  }
)

export const toggleSongStatus = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { id } = req.params

    try {
      const song = await dynamoDBSongService.toggleSongActive(id)

      const response: ApiResponse = {
        success: true,
        data: { song },
        message: `Song ${song.isActive ? 'activated' : 'deactivated'} successfully`,
      }

      res.status(200).json(response)
    } catch (error: any) {
      if (error.message.includes('not found')) {
        throw new AppError('Song not found', 404, 'SONG_NOT_FOUND')
      }
      throw new AppError(
        `Failed to toggle song status: ${error.message}`,
        500,
        'SONG_TOGGLE_ERROR'
      )
    }
  }
)

// Enhanced song creation endpoint with file upload support
export const createEnhancedSong = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { title, titleKannada, category, description, tags, youtubeUrl } =
      req.body
    const files = req.files as
      | { [fieldname: string]: Express.Multer.File[] }
      | undefined

    // Process tags - handle both array and comma-separated string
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
      throw new AppError(
        'At least one content type is required: song file, lyrics file, or YouTube URL',
        400,
        'CONTENT_REQUIRED'
      )
    }

    // Validate and process YouTube URL if provided
    let youtubeMetadata
    if (hasYouTubeUrl) {
      const youtubeValidation =
        await youTubeService.validateAndFetchMetadata(youtubeUrl)
      if (!youtubeValidation.isValid) {
        throw new AppError(
          youtubeValidation.error || 'Invalid YouTube URL',
          400,
          'INVALID_YOUTUBE_URL'
        )
      }
      youtubeMetadata = youtubeValidation.metadata
    }

    try {
      // Create the song document first
      const songData = {
        title,
        titleKannada: titleKannada || undefined,
        category: category as SongCategory,
        description: description || undefined,
        tags: processedTags,
        youtubeUrl: hasYouTubeUrl ? youtubeUrl : undefined,
        youtubeMetadata: youtubeMetadata || undefined,
        status: 'active' as SongStatus,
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
          throw new AppError(
            `Song creation failed: ${uploadErrors.join(', ')}`,
            400,
            'UPLOAD_FAILED'
          )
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

        if (uploadError instanceof AppError) {
          throw uploadError
        }

        throw new AppError(
          'Song creation failed during file upload',
          500,
          'UPLOAD_ERROR'
        )
      }
    } catch (error: any) {
      throw new AppError(
        `Failed to create enhanced song: ${error.message}`,
        500,
        'ENHANCED_SONG_CREATE_ERROR'
      )
    }
  }
)

// Get available categories from actual song data
export const getAvailableCategories = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    try {
      // Get category statistics from DynamoDB
      const categoryStats = await dynamoDBSongService.getCategoryStats()

      // Map enhanced categories to legacy categories for backward compatibility
      const categoryMapping = {
        'Bhava Geete': 'Classical',
        'Janapada Geete': 'Folk',
        'Devara Naama': 'Devotional',
        'Tatva Geete': 'Classical',
        'Desha Bhakti Geete': 'Folk',
        Others: 'Classical',
      }

      // Create category info with counts
      const categoryInfo = categoryStats.map(stat => {
        const legacyCategory =
          categoryMapping[stat.category as keyof typeof categoryMapping] ||
          'Classical'

        return {
          value: stat.category,
          label: stat.category,
          legacyValue: legacyCategory,
          count: stat.songCount || 0, // Use songCount property
        }
      })

      // Group by legacy categories for frontend compatibility
      const legacyCategories = categoryInfo.reduce((acc, cat) => {
        const existing = acc.find(item => item.value === cat.legacyValue)
        if (existing) {
          existing.count += cat.count
          existing.enhancedCategories = existing.enhancedCategories || []
          existing.enhancedCategories.push({
            value: cat.value,
            label: cat.label,
            count: cat.count,
          })
        } else {
          acc.push({
            value: cat.legacyValue,
            label: cat.legacyValue,
            count: cat.count,
            enhancedCategories: [
              {
                value: cat.value,
                label: cat.label,
                count: cat.count,
              },
            ],
          })
        }
        return acc
      }, [] as any[])

      // Add "All Categories" option with total count
      const totalCount = categoryInfo.reduce((sum, cat) => sum + cat.count, 0)
      const allCategoriesOption = {
        value: 'All Categories',
        label: 'All Categories',
        count: totalCount,
        enhancedCategories: categoryInfo,
      }

      // Sort by count (descending) then alphabetically
      legacyCategories.sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count
        return a.label.localeCompare(b.label)
      })

      // Add "All Categories" at the beginning
      const finalCategories = [allCategoriesOption, ...legacyCategories]

      const response: ApiResponse = {
        success: true,
        data: {
          categories: finalCategories,
          enhancedCategories: categoryInfo,
          mapping: categoryMapping,
        },
      }

      res.status(200).json(response)
    } catch (error: any) {
      console.error('Error fetching categories:', error)
      throw new AppError(
        `Failed to fetch categories: ${error.message}`,
        500,
        'CATEGORIES_FETCH_ERROR'
      )
    }
  }
)

// YouTube URL validation endpoint
export const validateYouTubeUrl = asyncHandler(
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { url } = req.body

    if (!url || typeof url !== 'string') {
      throw new AppError('YouTube URL is required', 400, 'URL_REQUIRED')
    }

    try {
      const validationResult = await youTubeService.validateAndFetchMetadata(
        url.trim()
      )

      const response: ApiResponse = {
        success: validationResult.isValid,
        data: validationResult.isValid
          ? {
              metadata: validationResult.metadata,
              embedUrl: validationResult.metadata?.videoId
                ? youTubeService.generateEmbedUrl(
                    validationResult.metadata.videoId
                  )
                : undefined,
              watchUrl: validationResult.metadata?.videoId
                ? youTubeService.generateWatchUrl(
                    validationResult.metadata.videoId
                  )
                : undefined,
            }
          : undefined,
        error: validationResult.isValid
          ? undefined
          : {
              message: validationResult.error || 'Invalid YouTube URL',
              code: 'INVALID_YOUTUBE_URL',
            },
      }

      res.status(validationResult.isValid ? 200 : 400).json(response)
    } catch (error) {
      console.error('YouTube validation error:', error)
      throw new AppError(
        'Failed to validate YouTube URL',
        500,
        'YOUTUBE_VALIDATION_ERROR'
      )
    }
  }
)

// Refresh file URL endpoint for expired presigned URLs
export const refreshFileUrl = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    // Ensure DynamoDB connection
    await connectDynamoDB()

    const { songId, fileType } = req.params

    if (!['song', 'lyrics', 'thumbnail'].includes(fileType)) {
      throw new AppError('Invalid file type', 400, 'INVALID_FILE_TYPE')
    }

    try {
      const song = await dynamoDBSongService.getSong(songId)
      if (!song || !song.isActive) {
        throw new AppError('Song not found', 404, 'SONG_NOT_FOUND')
      }

      let s3Key: string | undefined
      let currentUrl: string | undefined

      // Get the S3 key based on file type
      switch (fileType) {
        case 'song':
          s3Key = song.songFileMetadata?.key
          currentUrl = song.songFileUrl
          break
        case 'lyrics':
          s3Key = song.lyricsFileMetadata?.key
          currentUrl = song.lyricsFileUrl
          break
        case 'thumbnail':
          s3Key = song.thumbnailFileMetadata?.key
          currentUrl = song.thumbnailUrl
          break
      }

      if (!s3Key || !currentUrl) {
        throw new AppError(`No ${fileType} file found for this song`, 404, 'FILE_NOT_FOUND')
      }

      // Generate new presigned URL
      const newUrl = await fileUploadService.generatePresignedUrl(s3Key, 3600) // 1 hour expiry

      if (!newUrl) {
        throw new AppError('Failed to generate new file URL', 500, 'URL_GENERATION_FAILED')
      }

      // Update the song with the new URL
      const updateData: any = {}
      switch (fileType) {
        case 'song':
          updateData.songFileUrl = newUrl
          break
        case 'lyrics':
          updateData.lyricsFileUrl = newUrl
          break
        case 'thumbnail':
          updateData.thumbnailUrl = newUrl
          break
      }

      await dynamoDBSongService.updateSong(songId, updateData)

      const response: ApiResponse = {
        success: true,
        data: {
          url: newUrl,
          expiresIn: 3600,
          fileType,
        },
        message: 'File URL refreshed successfully',
      }

      res.status(200).json(response)
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error
      }
      throw new AppError(
        `Failed to refresh file URL: ${error.message}`,
        500,
        'FILE_URL_REFRESH_ERROR'
      )
    }
  }
)
