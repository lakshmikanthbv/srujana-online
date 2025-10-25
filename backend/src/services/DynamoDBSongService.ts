import { dynamoDBErrorHandler, ErrorContext } from './DynamoDBErrorHandler'
import {
    APISong,
    CategoryStats,
    CreateSongRequest,
    DynamoSongItem,
    ListSongsOptions,
    PaginatedResult,
    SearchQuery,
    TABLE_NAMES,
    UpdateSongRequest,
    validateSongContent,
    validateSongData
} from './DynamoDBModels'

import {
    buildSearchFilterExpression,
    buildSongFilterExpression,
    createCategoryItem,
    createCategoryUpdateExpression,
    createSongRequestToDynamoItem,
    createSongUpdateExpression,
    dynamoItemToAPISong,
    dynamoItemToCategoryStats,
    generateCategoryGSIKeys,
} from './DynamoDBTransformations'

import { dynamoDBPerformanceOptimizer } from './DynamoDBPerformanceOptimizer'
import { dynamoDBConnection } from './DynamoDBService'

export class DynamoDBSongService {
  private tableName = TABLE_NAMES.SONGS

  // Create a new song
  async createSong(songData: CreateSongRequest, uploadedBy?: string): Promise<APISong> {
    // Validate song data
    const validation = validateSongData(songData)
    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`)
    }

    const context: ErrorContext = {
      operation: 'createSong',
      tableName: this.tableName,
      itemId: songData.title,
      userId: uploadedBy,
      timestamp: Date.now()
    }

    return await dynamoDBErrorHandler.executeWithRetry(async () => {
      // Transform request to DynamoDB item
      const dynamoItem = createSongRequestToDynamoItem(songData, uploadedBy)

      // Put item in DynamoDB
      await dynamoDBConnection.put({
        TableName: this.tableName,
        Item: dynamoItem,
        ConditionExpression: 'attribute_not_exists(PK)', // Prevent overwriting existing songs
      })

      // Update category count
      await this.updateCategoryCount(songData.category, 1)

      // Transform back to API format and return
      return dynamoItemToAPISong(dynamoItem)
    }, context, {
      maxRetries: 2,
      retryDelay: 1000,
      fallbackStrategy: 'skip'
    })
  }

  // Get a song by ID
  async getSong(songId: string): Promise<APISong | null> {
    const context: ErrorContext = {
      operation: 'getSong',
      tableName: this.tableName,
      itemId: songId,
      timestamp: Date.now()
    }

    return await dynamoDBErrorHandler.executeWithRetry(async () => {
      const result = await dynamoDBConnection.get({
        TableName: this.tableName,
        Key: {
          PK: songId,
          SK: 'SONG',
        },
      })

      if (!result.Item) {
        return null
      }

      return dynamoItemToAPISong(result.Item as DynamoSongItem)
    }, context, {
      maxRetries: 3,
      retryDelay: 500,
      fallbackStrategy: 'cache'
    })
  }

  // Update a song
  async updateSong(songId: string, updates: UpdateSongRequest, uploadedBy?: string): Promise<APISong> {
    // Validate content if provided
    if (Object.keys(updates).some(key => ['songFileUrl', 'youtubeUrl', 'lyricsFileUrl', 'lyricsImages'].includes(key))) {
      const contentValidation = validateSongContent(updates)
      if (!contentValidation.isValid) {
        throw new Error(`Content validation failed: ${contentValidation.errors.join(', ')}`)
      }
    }

    try {
      // Get current song to check category change
      const currentSong = await this.getSong(songId)
      if (!currentSong) {
        throw new Error('Song not found')
      }

      // Create update expression
      const updateExpression = createSongUpdateExpression(updates, uploadedBy)

      // Update the song
      const result = await dynamoDBConnection.update({
        TableName: this.tableName,
        Key: {
          PK: songId,
          SK: 'SONG',
        },
        ...updateExpression,
        ReturnValues: 'ALL_NEW',
      })

      // Update category counts if category changed
      if (updates.category && updates.category !== currentSong.category) {
        await this.updateCategoryCount(currentSong.category, -1) // Decrease old category
        await this.updateCategoryCount(updates.category, 1) // Increase new category
      }

      return dynamoItemToAPISong(result.Attributes as DynamoSongItem)
    } catch (error: any) {
      throw new Error(`Failed to update song: ${error.message}`)
    }
  }

  // Delete a song
  async deleteSong(songId: string): Promise<void> {
    try {
      // Get song first to update category count
      const song = await this.getSong(songId)
      if (!song) {
        throw new Error('Song not found')
      }

      // Delete the song
      await dynamoDBConnection.delete({
        TableName: this.tableName,
        Key: {
          PK: songId,
          SK: 'SONG',
        },
        ConditionExpression: 'attribute_exists(PK)', // Ensure song exists
      })

      // Update category count
      await this.updateCategoryCount(song.category, -1)
    } catch (error: any) {
      if (error.name === 'ConditionalCheckFailedException') {
        throw new Error('Song not found')
      }
      throw new Error(`Failed to delete song: ${error.message}`)
    }
  }

  // List songs with pagination and filtering
  async listSongs(options: ListSongsOptions = {}): Promise<PaginatedResult<APISong>> {
    const {
      limit = 20,
      exclusiveStartKey,
      category,
      status,
      isActive = true,
      uploadedBy,
      sortOrder = 'desc',
    } = options

    try {
      let queryParams: any
      let operation: 'query' | 'scan' = 'scan'
      let cacheKey: string

      if (category) {
        // Use GSI1 for category-based queries
        const categoryGSI = generateCategoryGSIKeys(category, 0)
        
        queryParams = {
          TableName: this.tableName,
          IndexName: 'GSI1-CategoryIndex',
          KeyConditionExpression: 'GSI1PK = :categoryPK',
          ExpressionAttributeValues: {
            ':categoryPK': categoryGSI.GSI1PK,
          },
          ScanIndexForward: sortOrder === 'asc',
          Limit: limit,
          ExclusiveStartKey: exclusiveStartKey,
          ...buildSongFilterExpression({ status, isActive }),
        }
        operation = 'query'
        cacheKey = `listSongs:category:${category}:${limit}:${sortOrder}:${JSON.stringify({ status, isActive })}`
      } else if (uploadedBy) {
        // Use GSI2 for user-based queries
        queryParams = {
          TableName: this.tableName,
          IndexName: 'GSI2-UserIndex',
          KeyConditionExpression: 'GSI2PK = :userPK',
          ExpressionAttributeValues: {
            ':userPK': `USER#${uploadedBy}`,
          },
          ScanIndexForward: sortOrder === 'asc',
          Limit: limit,
          ExclusiveStartKey: exclusiveStartKey,
          ...buildSongFilterExpression({ status, isActive, category }),
        }
        operation = 'query'
        cacheKey = `listSongs:user:${uploadedBy}:${limit}:${sortOrder}:${JSON.stringify({ status, isActive, category })}`
      } else {
        // Scan all songs with filters
        queryParams = {
          TableName: this.tableName,
          Limit: limit,
          ExclusiveStartKey: exclusiveStartKey,
          ...buildSongFilterExpression({ status, isActive, category }),
        }
        operation = 'scan'
        cacheKey = `listSongs:all:${limit}:${JSON.stringify({ status, isActive, category })}`
      }

      // Use performance optimizer for caching and optimization
      const { result } = await dynamoDBPerformanceOptimizer.executeOptimizedQuery(
        operation,
        queryParams,
        exclusiveStartKey ? undefined : cacheKey, // Only cache first page
        {
          expectedResultSize: limit > 50 ? 'large' : 'small',
          frequentlyAccessed: !exclusiveStartKey, // First page is frequently accessed
          category,
          userId: uploadedBy
        }
      )

      // Transform items to API format
      const songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

      return {
        items: songs,
        lastEvaluatedKey: result.LastEvaluatedKey,
        hasMore: !!result.LastEvaluatedKey,
        totalCount: result.Count,
      }
    } catch (error: any) {
      throw new Error(`Failed to list songs: ${error.message}`)
    }
  }

  // Search songs by text
  async searchSongs(query: SearchQuery): Promise<PaginatedResult<APISong>> {
    const {
      searchTerm,
      limit = 20,
      exclusiveStartKey,
      category,
      sortOrder = 'desc',
    } = query

    if (!searchTerm || searchTerm.trim().length === 0) {
      throw new Error('Search term is required')
    }

    try {
      // Use scan with filter expression for text search
      const filterExpression = buildSearchFilterExpression(searchTerm.toLowerCase(), {
        category,
        isActive: true,
      })

      const scanParams = {
        TableName: this.tableName,
        Limit: limit,
        ExclusiveStartKey: exclusiveStartKey,
        ...filterExpression,
      }

      // Generate cache key for search (only cache first page)
      const cacheKey = exclusiveStartKey ? undefined : `searchSongs:${searchTerm}:${category || 'all'}:${limit}:${sortOrder}`

      // Use performance optimizer for caching and optimization
      const { result } = await dynamoDBPerformanceOptimizer.executeOptimizedQuery(
        'scan',
        scanParams,
        cacheKey,
        {
          expectedResultSize: 'small',
          frequentlyAccessed: !exclusiveStartKey,
          category
        }
      )

      // Transform items to API format
      let songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

      // Sort by relevance and creation date
      songs = songs.sort((a: APISong, b: APISong) => {
        // Calculate relevance score
        const scoreA = this.calculateRelevanceScore(a, searchTerm)
        const scoreB = this.calculateRelevanceScore(b, searchTerm)
        
        if (scoreA !== scoreB) {
          return scoreB - scoreA // Higher score first
        }
        
        // If same relevance, sort by creation date
        const dateA = new Date(a.createdAt).getTime()
        const dateB = new Date(b.createdAt).getTime()
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB
      })

      return {
        items: songs,
        lastEvaluatedKey: result.LastEvaluatedKey,
        hasMore: !!result.LastEvaluatedKey,
        totalCount: result.Count,
      }
    } catch (error: any) {
      throw new Error(`Failed to search songs: ${error.message}`)
    }
  }

  // Get songs by category (optimized query)
  async getSongsByCategory(category: string, options: ListSongsOptions = {}): Promise<PaginatedResult<APISong>> {
    return this.listSongs({ ...options, category })
  }

  // Get songs by user (optimized query)
  async getSongsByUser(userId: string, options: ListSongsOptions = {}): Promise<PaginatedResult<APISong>> {
    return this.listSongs({ ...options, uploadedBy: userId })
  }

  // Get songs with pagination and filtering (alias for listSongs)
  async getSongs(options: ListSongsOptions & { search?: string } = {}): Promise<{
    songs: APISong[]
    total: number
    hasMore: boolean
    categories: CategoryStats[]
  }> {
    const { search, ...listOptions } = options
    
    let result: PaginatedResult<APISong>
    
    if (search) {
      // Use search functionality
      result = await this.searchSongs({
        searchTerm: search,
        limit: listOptions.limit,
        category: listOptions.category,
        status: listOptions.status
      })
    } else {
      // Use regular listing
      result = await this.listSongs(listOptions)
    }

    // Get category stats
    const categories = await this.getCategoryStats()

    return {
      songs: result.items,
      total: result.totalCount || 0,
      hasMore: result.hasMore,
      categories
    }
  }

  // Get category statistics
  async getCategoryStats(): Promise<CategoryStats[]> {
    try {
      const result = await dynamoDBConnection.query({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :categoryPK',
        ExpressionAttributeValues: {
          ':categoryPK': 'CATEGORY',
        },
      })

      return result.Items?.map((item: any) => dynamoItemToCategoryStats(item)) || []
    } catch (error: any) {
      throw new Error(`Failed to get category stats: ${error.message}`)
    }
  }

  // Update category count (internal method)
  private async updateCategoryCount(category: string, delta: number): Promise<void> {
    try {
      const updateExpression = createCategoryUpdateExpression(delta)
      
      await dynamoDBConnection.update({
        TableName: this.tableName,
        Key: {
          PK: 'CATEGORY',
          SK: category,
        },
        ...updateExpression,
        // Create category if it doesn't exist
        ConditionExpression: 'attribute_exists(PK) OR attribute_not_exists(PK)',
      })
    } catch (error: any) {
      // If category doesn't exist, create it
      if (error.name === 'ConditionalCheckFailedException') {
        const categoryItem = createCategoryItem(category, Math.max(0, delta))
        await dynamoDBConnection.put({
          TableName: this.tableName,
          Item: categoryItem,
        })
      } else {
        console.error(`Failed to update category count for ${category}:`, error)
        // Don't throw error for category count updates to avoid breaking song operations
      }
    }
  }

  // Calculate relevance score for search results
  private calculateRelevanceScore(song: APISong, searchTerm: string): number {
    const term = searchTerm.toLowerCase()
    let score = 0

    // Title match (highest weight)
    if (song.title.toLowerCase().includes(term)) {
      score += 10
      if (song.title.toLowerCase().startsWith(term)) {
        score += 5 // Bonus for starting with search term
      }
    }

    // Kannada title match
    if (song.titleKannada && song.titleKannada.toLowerCase().includes(term)) {
      score += 8
    }

    // Description match
    if (song.description && song.description.toLowerCase().includes(term)) {
      score += 3
    }

    // Tags match
    const matchingTags = song.tags.filter(tag => tag.toLowerCase().includes(term))
    score += matchingTags.length * 2

    return score
  }

  // Batch operations for efficiency
  async batchGetSongs(songIds: string[]): Promise<APISong[]> {
    if (songIds.length === 0) {
      return []
    }

    try {
      // DynamoDB batch get limit is 100 items
      const batches = []
      for (let i = 0; i < songIds.length; i += 100) {
        batches.push(songIds.slice(i, i + 100))
      }

      const allSongs: APISong[] = []

      for (const batch of batches) {
        const keys = batch.map(id => ({ PK: id, SK: 'SONG' }))
        
        const result = await dynamoDBConnection.batchGet({
          RequestItems: {
            [this.tableName]: {
              Keys: keys,
            },
          },
        })

        const songs = result.Responses?.[this.tableName]?.map((item: DynamoSongItem) => 
          dynamoItemToAPISong(item)
        ) || []

        allSongs.push(...songs)
      }

      return allSongs
    } catch (error: any) {
      throw new Error(`Failed to batch get songs: ${error.message}`)
    }
  }

  // Find song by title (for lyrics upload matching)
  async findSongByTitle(title: string): Promise<APISong | null> {
    try {
      // Use scan with filter for title matching
      const result = await dynamoDBConnection.scan({
        TableName: this.tableName,
        FilterExpression: 'contains(#title, :title) AND #isActive = :isActive',
        ExpressionAttributeNames: {
          '#title': 'title',
          '#isActive': 'isActive',
        },
        ExpressionAttributeValues: {
          ':title': title.toLowerCase(),
          ':isActive': true,
        },
        Limit: 1,
      })

      if (!result.Items || result.Items.length === 0) {
        return null
      }

      return dynamoItemToAPISong(result.Items[0] as DynamoSongItem)
    } catch (error: any) {
      throw new Error(`Failed to find song by title: ${error.message}`)
    }
  }

  // Find or create song for lyrics-only uploads
  async findOrCreateSongForLyrics(
    title: string,
    category: string,
    description?: string
  ): Promise<APISong> {
    try {
      // First try to find existing song
      const existingSong = await this.findSongByTitle(title)
      if (existingSong) {
        return existingSong
      }

      // Create new song for lyrics
      const songData: CreateSongRequest = {
        title,
        category: category as any,
        description: description || 'Lyrics available as image',
        tags: [],
        status: 'draft',
      }

      return await this.createSong(songData)
    } catch (error: any) {
      throw new Error(`Failed to find or create song for lyrics: ${error.message}`)
    }
  }

  // Toggle song active status
  async toggleSongActive(songId: string): Promise<APISong> {
    try {
      const song = await this.getSong(songId)
      if (!song) {
        throw new Error('Song not found')
      }

      return await this.updateSong(songId, { isActive: !song.isActive })
    } catch (error: any) {
      throw new Error(`Failed to toggle song active status: ${error.message}`)
    }
  }

  // Add tags to song
  async addTagsToSong(songId: string, newTags: string[]): Promise<APISong> {
    try {
      const song = await this.getSong(songId)
      if (!song) {
        throw new Error('Song not found')
      }

      const uniqueTags = Array.from(new Set([...song.tags, ...newTags]))
      const validTags = uniqueTags.filter(tag => tag.trim().length > 0 && tag.length <= 50)

      return await this.updateSong(songId, { tags: validTags })
    } catch (error: any) {
      throw new Error(`Failed to add tags to song: ${error.message}`)
    }
  }

  // Remove tags from song
  async removeTagsFromSong(songId: string, tagsToRemove: string[]): Promise<APISong> {
    try {
      const song = await this.getSong(songId)
      if (!song) {
        throw new Error('Song not found')
      }

      const updatedTags = song.tags.filter(tag => !tagsToRemove.includes(tag))

      return await this.updateSong(songId, { tags: updatedTags })
    } catch (error: any) {
      throw new Error(`Failed to remove tags from song: ${error.message}`)
    }
  }

  // Get total songs count
  async getTotalSongsCount(): Promise<number> {
    try {
      const result = await dynamoDBConnection.scan({
        TableName: TABLE_NAMES.SONGS,
        FilterExpression: 'SK = :sk',
        ExpressionAttributeValues: {
          ':sk': 'SONG'
        },
        Select: 'COUNT'
      })
      return result.Count || 0
    } catch (error) {
      console.error('Error getting total songs count:', error)
      return 0
    }
  }

  // Get active songs count
  async getActiveSongsCount(): Promise<number> {
    try {
      const result = await dynamoDBConnection.scan({
        TableName: TABLE_NAMES.SONGS,
        FilterExpression: 'SK = :sk AND #status = :status',
        ExpressionAttributeNames: {
          '#status': 'status'
        },
        ExpressionAttributeValues: {
          ':sk': 'SONG',
          ':status': 'active'
        },
        Select: 'COUNT'
      })
      return result.Count || 0
    } catch (error) {
      console.error('Error getting active songs count:', error)
      return 0
    }
  }

  // Update file metadata
  async updateSongMetadata(
    songId: string,
    type: 'song' | 'lyrics' | 'thumbnail',
    metadata: any
  ): Promise<APISong> {
    try {
      const updates: UpdateSongRequest = {}
      
      switch (type) {
        case 'song':
          updates.songFileMetadata = metadata
          break
        case 'lyrics':
          updates.lyricsFileMetadata = metadata
          break
        case 'thumbnail':
          updates.thumbnailFileMetadata = metadata
          break
      }

      return await this.updateSong(songId, updates)
    } catch (error: any) {
      throw new Error(`Failed to update song metadata: ${error.message}`)
    }
  }

  // Refresh category counts by scanning all songs (admin utility)
  async refreshCategoryStats(): Promise<CategoryStats[]> {
    try {
      // Get all songs and count by category
      const result = await dynamoDBConnection.scan({
        TableName: this.tableName,
        FilterExpression: 'SK = :sk AND #isActive = :isActive',
        ExpressionAttributeNames: {
          '#isActive': 'isActive',
        },
        ExpressionAttributeValues: {
          ':sk': 'SONG',
          ':isActive': true,
        },
        ProjectionExpression: 'category',
      })

      // Count songs by category
      const categoryCounts: Record<string, number> = {}
      result.Items?.forEach((item: any) => {
        const category = item.category
        categoryCounts[category] = (categoryCounts[category] || 0) + 1
      })

      // Update category items in DynamoDB
      const categoryStats: CategoryStats[] = []
      for (const [category, count] of Object.entries(categoryCounts)) {
        const categoryItem = createCategoryItem(category, count)
        
        await dynamoDBConnection.put({
          TableName: this.tableName,
          Item: categoryItem,
        })

        categoryStats.push({
          category,
          songCount: count,
          lastUpdated: new Date(),
          isActive: true,
        })
      }

      // Also ensure all defined categories exist (even with 0 count)
      const allCategories = [
        'Bhava Geete',
        'Janapada Geete', 
        'Devara Naama',
        'Tatva Geete',
        'Desha Bhakti Geete',
        'Others'
      ]

      for (const category of allCategories) {
        if (!categoryCounts[category]) {
          const categoryItem = createCategoryItem(category, 0)
          
          await dynamoDBConnection.put({
            TableName: this.tableName,
            Item: categoryItem,
          })

          categoryStats.push({
            category,
            songCount: 0,
            lastUpdated: new Date(),
            isActive: true,
          })
        }
      }

      return categoryStats
    } catch (error: any) {
      throw new Error(`Failed to refresh category stats: ${error.message}`)
    }
  }
}

// Export singleton instance
export const dynamoDBSongService = new DynamoDBSongService()
export default dynamoDBSongService