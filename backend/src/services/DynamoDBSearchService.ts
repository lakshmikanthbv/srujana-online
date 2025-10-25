import {
    APISong,
    DynamoSongItem,
    ListSongsOptions,
    PaginatedResult,
    SearchQuery,
    SongCategory,
    SongStatus,
    TABLE_NAMES
} from './DynamoDBModels'

import {
    buildSongFilterExpression,
    dynamoItemToAPISong,
    generateCategoryGSIKeys
} from './DynamoDBTransformations'

import { dynamoDBPerformanceOptimizer } from './DynamoDBPerformanceOptimizer'
import { dynamoDBConnection } from './DynamoDBService'

export interface AdvancedSearchOptions {
  searchTerm?: string
  categories?: SongCategory[]
  status?: SongStatus[]
  isActive?: boolean
  uploadedBy?: string
  tags?: string[]
  hasAudio?: boolean
  hasVideo?: boolean
  hasLyrics?: boolean
  dateRange?: {
    start: Date
    end: Date
  }
  sortBy?: 'relevance' | 'date' | 'title' | 'category'
  sortOrder?: 'asc' | 'desc'
  limit?: number
  exclusiveStartKey?: any
}

export interface SearchStats {
  totalResults: number
  categoryBreakdown: Record<string, number>
  statusBreakdown: Record<string, number>
  executionTime: number
  queryType: 'scan' | 'query' | 'batch'
}

export class DynamoDBSearchService {
  private tableName = TABLE_NAMES.SONGS
  
  // Simple in-memory cache for search results
  private searchCache = new Map<string, {
    result: PaginatedResult<APISong>
    timestamp: number
    ttl: number
  }>()
  
  // Cache configuration
  private readonly CACHE_TTL = 5 * 60 * 1000 // 5 minutes
  private readonly MAX_CACHE_SIZE = 100 // Maximum number of cached searches
  
  // Search analytics
  private searchStats = {
    totalSearches: 0,
    cacheHits: 0,
    cacheMisses: 0,
    averageResponseTime: 0,
    popularTerms: new Map<string, number>(),
  }
  
  // DynamoDB usage tracking (approximate)
  private dynamoUsage = {
    readCapacityUnits: 0,
    writeCapacityUnits: 0,
    scanOperations: 0,
    queryOperations: 0,
    lastReset: Date.now(),
  }
  
  // Free tier limits (monthly)
  private readonly FREE_TIER_LIMITS = {
    readCapacityUnits: 25 * 60 * 60 * 24 * 30, // 25 RCU * seconds in a month
    writeCapacityUnits: 25 * 60 * 60 * 24 * 30, // 25 WCU * seconds in a month
    storage: 25 * 1024 * 1024 * 1024, // 25 GB
  }

  // Advanced search with multiple filters and optimizations
  async advancedSearch(options: AdvancedSearchOptions): Promise<{
    results: PaginatedResult<APISong>
    stats: SearchStats
  }> {
    const startTime = Date.now()
    const {
      searchTerm,
      categories = [],
      status = [],
      isActive = true,
      uploadedBy,
      sortOrder = 'desc',
      limit = 20,
      exclusiveStartKey,
    } = options

    try {
      let results: PaginatedResult<APISong>
      let queryType: 'scan' | 'query' | 'batch' = 'scan'

      // Optimize query strategy based on filters
      if (categories.length === 1 && !searchTerm) {
        // Single category query - use GSI for efficiency
        results = await this.querySingleCategory(categories[0] as SongCategory, {
          status: status[0],
          isActive,
          uploadedBy,
          limit,
          exclusiveStartKey,
          sortOrder,
        })
        queryType = 'query'
      } else if (uploadedBy && !searchTerm) {
        // User-specific query - use GSI for efficiency
        results = await this.queryUserSongs(uploadedBy, {
          category: categories[0],
          status: status[0],
          isActive,
          limit,
          exclusiveStartKey,
          sortOrder,
        })
        queryType = 'query'
      } else {
        // Complex search - use optimized scan
        results = await this.performComplexSearch(options)
        queryType = 'scan'
      }

      // Apply additional filters and sorting
      results = await this.applyAdvancedFilters(results, options)

      // Calculate statistics
      const stats = await this.calculateSearchStats(results, Date.now() - startTime, queryType)

      return { results, stats }
    } catch (error: any) {
      throw new Error(`Advanced search failed: ${error.message}`)
    }
  }

  // Category-based search using GSI (most efficient)
  async searchByCategory(
    category: SongCategory,
    options: ListSongsOptions = {}
  ): Promise<PaginatedResult<APISong>> {
    const {
      limit = 20,
      exclusiveStartKey,
      status,
      isActive = true,
      sortOrder = 'desc',
    } = options

    try {
      // Handle "All Categories" case by using scan instead of category query
      if ((category as any) === 'All Categories' || !category) {
        return await this.performComplexSearch({
          limit,
          exclusiveStartKey,
          isActive,
          sortOrder,
        })
      }

      return await this.querySingleCategory(category, {
        status,
        isActive,
        limit,
        exclusiveStartKey,
        sortOrder,
      })
    } catch (error: any) {
      throw new Error(`Category search failed: ${error.message}`)
    }
  }

  // Text-based search with free tier optimization and caching
  async searchByText(query: SearchQuery): Promise<PaginatedResult<APISong>> {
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

    const startTime = Date.now()
    
    // Generate cache key (only cache first page results without exclusiveStartKey)
    const cacheKey = !exclusiveStartKey ? this.generateCacheKey(searchTerm, {
      category,
      limit,
      sortOrder,
      includeInactive: false,
    }) : null
    
    // Check cache first (only for first page)
    if (cacheKey) {
      const cachedResult = this.getCachedResult(cacheKey)
      if (cachedResult) {
        this.updateSearchStats(searchTerm, Date.now() - startTime, true)
        return cachedResult
      }
    }

    try {
      let result: PaginatedResult<APISong>
      
      // Use parallel scanning for better performance on large datasets
      if (category) {
        // If category is specified, use GSI first then filter
        const categoryResults = await this.querySingleCategory(category, {
          limit: limit * 2, // Get more results to account for filtering
          exclusiveStartKey,
          sortOrder,
        })

        // Filter results by search term
        const filteredSongs = categoryResults.items.filter((song: APISong) =>
          this.matchesSearchTerm(song, searchTerm)
        )

        // Sort by relevance
        const sortedSongs = this.sortByRelevance(filteredSongs, searchTerm)

        result = {
          items: sortedSongs.slice(0, limit),
          lastEvaluatedKey: categoryResults.lastEvaluatedKey,
          hasMore: sortedSongs.length > limit || categoryResults.hasMore,
          totalCount: filteredSongs.length,
        }
      } else {
        // Full text search using scan with optimizations
        result = await this.performTextSearch(searchTerm, {
          limit,
          exclusiveStartKey,
          sortOrder,
        })
      }
      
      // Cache the result (only first page)
      if (cacheKey) {
        this.setCachedResult(cacheKey, result)
      }
      
      this.updateSearchStats(searchTerm, Date.now() - startTime, false)
      return result
    } catch (error: any) {
      throw new Error(`Text search failed: ${error.message}`)
    }
  }

  // Admin text search that includes inactive songs with caching
  async adminSearchByText(query: SearchQuery & { includeInactive?: boolean }): Promise<PaginatedResult<APISong>> {
    const {
      searchTerm,
      limit = 20,
      exclusiveStartKey,
      category,
      sortOrder = 'desc',
      includeInactive = true,
    } = query

    if (!searchTerm || searchTerm.trim().length === 0) {
      throw new Error('Search term is required')
    }

    const startTime = Date.now()
    
    // Generate cache key for admin search (only cache first page results)
    const cacheKey = !exclusiveStartKey ? this.generateCacheKey(searchTerm, {
      category,
      limit,
      sortOrder,
      includeInactive,
    }) : null
    
    // Check cache first (only for first page)
    if (cacheKey) {
      const cachedResult = this.getCachedResult(cacheKey)
      if (cachedResult) {
        this.updateSearchStats(searchTerm, Date.now() - startTime, true)
        return cachedResult
      }
    }

    try {
      // Admin search includes all songs (active and inactive)
      const result = await this.performAdminTextSearch(searchTerm, {
        limit,
        exclusiveStartKey,
        sortOrder,
        category,
        includeInactive,
      })
      
      // Cache the result (only first page)
      if (cacheKey) {
        this.setCachedResult(cacheKey, result)
      }
      
      this.updateSearchStats(searchTerm, Date.now() - startTime, false)
      return result
    } catch (error: any) {
      throw new Error(`Admin text search failed: ${error.message}`)
    }
  }

  // Tag-based search
  async searchByTags(tags: string[], options: ListSongsOptions = {}): Promise<PaginatedResult<APISong>> {
    const {
      limit = 20,
      exclusiveStartKey,
      category,
      isActive = true,
      sortOrder = 'desc',
    } = options

    if (tags.length === 0) {
      throw new Error('At least one tag is required')
    }

    try {
      // Build filter expression for tags
      const filterConditions: string[] = []
      const attributeNames: Record<string, string> = {}
      const attributeValues: Record<string, any> = {}

      tags.forEach((tag, index) => {
        const attrName = `#tag${index}`
        const attrValue = `:tag${index}`
        attributeNames[attrName] = 'tags'
        attributeValues[attrValue] = tag
        filterConditions.push(`contains(${attrName}, ${attrValue})`)
      })

      // Add other filters
      if (isActive !== undefined) {
        attributeNames['#isActive'] = 'isActive'
        attributeValues[':isActive'] = isActive
        filterConditions.push('#isActive = :isActive')
      }

      if (category) {
        attributeNames['#category'] = 'category'
        attributeValues[':category'] = category
        filterConditions.push('#category = :category')
      }

      const result = await dynamoDBConnection.scan({
        TableName: this.tableName,
        FilterExpression: filterConditions.join(' AND '),
        ExpressionAttributeNames: attributeNames,
        ExpressionAttributeValues: attributeValues,
        Limit: limit,
        ExclusiveStartKey: exclusiveStartKey,
      })

      // Transform and sort results
      let songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

      // Sort by tag match count and date
      songs = songs.sort((a: APISong, b: APISong) => {
        const matchCountA = this.countTagMatches(a.tags, tags)
        const matchCountB = this.countTagMatches(b.tags, tags)

        if (matchCountA !== matchCountB) {
          return matchCountB - matchCountA // More matches first
        }

        // If same match count, sort by date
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
      throw new Error(`Tag search failed: ${error.message}`)
    }
  }

  // Get popular songs (most favorited or recently added)
  async getPopularSongs(options: {
    timeframe?: 'week' | 'month' | 'year' | 'all'
    category?: SongCategory
    limit?: number
    exclusiveStartKey?: any
  } = {}): Promise<PaginatedResult<APISong>> {
    const { timeframe = 'month', category, limit = 20, exclusiveStartKey } = options

    try {
      // Calculate date threshold based on timeframe
      let dateThreshold = 0
      const now = Math.floor(Date.now() / 1000)
      
      switch (timeframe) {
        case 'week':
          dateThreshold = now - (7 * 24 * 60 * 60)
          break
        case 'month':
          dateThreshold = now - (30 * 24 * 60 * 60)
          break
        case 'year':
          dateThreshold = now - (365 * 24 * 60 * 60)
          break
        case 'all':
        default:
          dateThreshold = 0
          break
      }

      // Build filter expression
      const filterConditions = ['#isActive = :isActive']
      const attributeNames: Record<string, string> = { '#isActive': 'isActive' }
      const attributeValues: Record<string, any> = { ':isActive': true }

      if (dateThreshold > 0) {
        attributeNames['#createdAt'] = 'createdAt'
        attributeValues[':dateThreshold'] = dateThreshold
        filterConditions.push('#createdAt >= :dateThreshold')
      }

      if (category) {
        attributeNames['#category'] = 'category'
        attributeValues[':category'] = category
        filterConditions.push('#category = :category')
      }

      const result = await dynamoDBConnection.scan({
        TableName: this.tableName,
        FilterExpression: filterConditions.join(' AND '),
        ExpressionAttributeNames: attributeNames,
        ExpressionAttributeValues: attributeValues,
        Limit: limit * 2, // Get more results for better sorting
        ExclusiveStartKey: exclusiveStartKey,
      })

      // Transform and sort by popularity (creation date as proxy)
      let songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

      // Sort by creation date (newest first) as popularity proxy
      songs = songs.sort((a: APISong, b: APISong) => {
        const dateA = new Date(a.createdAt).getTime()
        const dateB = new Date(b.createdAt).getTime()
        return dateB - dateA
      })

      return {
        items: songs.slice(0, limit),
        lastEvaluatedKey: result.LastEvaluatedKey,
        hasMore: songs.length > limit || !!result.LastEvaluatedKey,
        totalCount: result.Count,
      }
    } catch (error: any) {
      throw new Error(`Failed to get popular songs: ${error.message}`)
    }
  }

  // Get search suggestions based on partial input
  async getSearchSuggestions(partialTerm: string, limit: number = 10): Promise<string[]> {
    if (!partialTerm || partialTerm.trim().length < 2) {
      return []
    }

    try {
      const term = partialTerm.toLowerCase().trim()

      // Search in titles and tags for suggestions
      const result = await dynamoDBConnection.scan({
        TableName: this.tableName,
        FilterExpression: '(contains(#title, :term) OR contains(#titleKannada, :term)) AND #isActive = :isActive',
        ExpressionAttributeNames: {
          '#title': 'title',
          '#titleKannada': 'titleKannada',
          '#isActive': 'isActive',
        },
        ExpressionAttributeValues: {
          ':term': term,
          ':isActive': true,
        },
        ProjectionExpression: 'title, titleKannada, tags',
        Limit: limit * 3, // Get more results to extract suggestions
      })

      const suggestions = new Set<string>()

      result.Items?.forEach((item: any) => {
        // Add title if it matches
        if (item.title && item.title.toLowerCase().includes(term)) {
          suggestions.add(item.title)
        }

        // Add Kannada title if it matches
        if (item.titleKannada && item.titleKannada.toLowerCase().includes(term)) {
          suggestions.add(item.titleKannada)
        }

        // Add matching tags
        if (item.tags) {
          item.tags.forEach((tag: string) => {
            if (tag.toLowerCase().includes(term)) {
              suggestions.add(tag)
            }
          })
        }
      })

      return Array.from(suggestions).slice(0, limit)
    } catch (error: any) {
      throw new Error(`Failed to get search suggestions: ${error.message}`)
    }
  }

  // Cache management methods
  
  private generateCacheKey(searchTerm: string, options: any): string {
    const normalizedTerm = searchTerm.toLowerCase().trim()
    const optionsStr = JSON.stringify({
      category: options.category,
      limit: options.limit,
      sortOrder: options.sortOrder,
      includeInactive: options.includeInactive,
    })
    return `${normalizedTerm}:${optionsStr}`
  }
  
  private getCachedResult(cacheKey: string): PaginatedResult<APISong> | null {
    const cached = this.searchCache.get(cacheKey)
    if (!cached) {
      return null
    }
    
    // Check if cache entry has expired
    if (Date.now() - cached.timestamp > cached.ttl) {
      this.searchCache.delete(cacheKey)
      return null
    }
    
    return cached.result
  }
  
  private setCachedResult(cacheKey: string, result: PaginatedResult<APISong>): void {
    // Implement LRU eviction if cache is full
    if (this.searchCache.size >= this.MAX_CACHE_SIZE) {
      const oldestKey = this.searchCache.keys().next().value as string
      if (oldestKey) {
        this.searchCache.delete(oldestKey)
      }
    }
    
    this.searchCache.set(cacheKey, {
      result: { ...result }, // Clone the result to avoid mutations
      timestamp: Date.now(),
      ttl: this.CACHE_TTL,
    })
  }
  
  private updateSearchStats(searchTerm: string, responseTime: number, cacheHit: boolean): void {
    this.searchStats.totalSearches++
    
    if (cacheHit) {
      this.searchStats.cacheHits++
    } else {
      this.searchStats.cacheMisses++
    }
    
    // Update average response time
    const totalTime = this.searchStats.averageResponseTime * (this.searchStats.totalSearches - 1) + responseTime
    this.searchStats.averageResponseTime = totalTime / this.searchStats.totalSearches
    
    // Track popular search terms
    const normalizedTerm = searchTerm.toLowerCase().trim()
    const currentCount = this.searchStats.popularTerms.get(normalizedTerm) || 0
    this.searchStats.popularTerms.set(normalizedTerm, currentCount + 1)
    
    // Keep only top 50 popular terms to prevent memory bloat
    if (this.searchStats.popularTerms.size > 50) {
      const sortedTerms = Array.from(this.searchStats.popularTerms.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 50)
      
      this.searchStats.popularTerms.clear()
      sortedTerms.forEach(([term, count]: [string, number]) => {
        this.searchStats.popularTerms.set(term, count)
      })
    }
  }
  
  // Track DynamoDB operation usage
  private trackDynamoUsage(operation: 'scan' | 'query', itemCount: number = 0): void {
    // Reset monthly counters if needed
    const now = Date.now()
    const monthsSinceReset = (now - this.dynamoUsage.lastReset) / (30 * 24 * 60 * 60 * 1000)
    
    if (monthsSinceReset >= 1) {
      this.dynamoUsage.readCapacityUnits = 0
      this.dynamoUsage.writeCapacityUnits = 0
      this.dynamoUsage.scanOperations = 0
      this.dynamoUsage.queryOperations = 0
      this.dynamoUsage.lastReset = now
    }
    
    // Estimate RCU usage (very approximate)
    const estimatedRCU = Math.ceil(itemCount / 4) // Assuming 4KB per item average
    this.dynamoUsage.readCapacityUnits += estimatedRCU
    
    if (operation === 'scan') {
      this.dynamoUsage.scanOperations++
    } else {
      this.dynamoUsage.queryOperations++
    }
  }
  
  // Get DynamoDB usage statistics
  getDynamoUsageStats(): {
    readCapacityUnits: number
    scanOperations: number
    queryOperations: number
    freeTierUsagePercent: {
      readCapacity: number
    }
    recommendations: string[]
  } {
    const readCapacityPercent = (this.dynamoUsage.readCapacityUnits / this.FREE_TIER_LIMITS.readCapacityUnits) * 100
    
    const recommendations: string[] = []
    
    if (readCapacityPercent > 80) {
      recommendations.push('Consider implementing more aggressive caching to reduce DynamoDB reads')
    }
    
    if (this.dynamoUsage.scanOperations > 1000) {
      recommendations.push('High number of scan operations detected. Consider using GSI queries where possible')
    }
    
    if (this.searchStats.cacheHits / this.searchStats.totalSearches < 0.3) {
      recommendations.push('Low cache hit rate. Consider increasing cache TTL or size')
    }
    
    return {
      readCapacityUnits: this.dynamoUsage.readCapacityUnits,
      scanOperations: this.dynamoUsage.scanOperations,
      queryOperations: this.dynamoUsage.queryOperations,
      freeTierUsagePercent: {
        readCapacity: Math.round(readCapacityPercent * 100) / 100,
      },
      recommendations,
    }
  }

  // Get search analytics
  getSearchAnalytics(): {
    totalSearches: number
    cacheHitRate: number
    averageResponseTime: number
    popularTerms: Array<{ term: string; count: number }>
    dynamoUsage: {
      readCapacityUnits: number
      scanOperations: number
      queryOperations: number
      freeTierUsagePercent: { readCapacity: number }
      recommendations: string[]
    }
  } {
    const cacheHitRate = this.searchStats.totalSearches > 0 
      ? (this.searchStats.cacheHits / this.searchStats.totalSearches) * 100 
      : 0
    
    const popularTerms = Array.from(this.searchStats.popularTerms.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([term, count]) => ({ term, count }))
    
    return {
      totalSearches: this.searchStats.totalSearches,
      cacheHitRate: Math.round(cacheHitRate * 100) / 100,
      averageResponseTime: Math.round(this.searchStats.averageResponseTime * 100) / 100,
      popularTerms,
      dynamoUsage: this.getDynamoUsageStats(),
    }
  }
  
  // Clear cache (useful for testing or manual cache invalidation)
  clearCache(): void {
    this.searchCache.clear()
  }

  // Private helper methods

  private async querySingleCategory(
    category: SongCategory | string,
    options: {
      status?: SongStatus
      isActive?: boolean
      uploadedBy?: string
      limit?: number
      exclusiveStartKey?: any
      sortOrder?: 'asc' | 'desc'
    }
  ): Promise<PaginatedResult<APISong>> {
    const { status, isActive, limit = 20, exclusiveStartKey, sortOrder = 'desc' } = options

    const categoryGSI = generateCategoryGSIKeys(category as SongCategory, 0)

    const queryParams = {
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

    // Generate cache key (only cache first page)
    const cacheKey = exclusiveStartKey ? undefined : `categoryQuery:${category}:${limit}:${sortOrder}:${JSON.stringify({ status, isActive })}`

    // Use performance optimizer
    const { result } = await dynamoDBPerformanceOptimizer.executeOptimizedQuery(
      'query',
      queryParams,
      cacheKey,
      {
        expectedResultSize: limit > 50 ? 'large' : 'small',
        frequentlyAccessed: !exclusiveStartKey,
        category: category as string
      }
    )
    
    // Track DynamoDB usage
    this.trackDynamoUsage('query', result.Items?.length || 0)

    const songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

    return {
      items: songs,
      lastEvaluatedKey: result.LastEvaluatedKey,
      hasMore: !!result.LastEvaluatedKey,
      totalCount: result.Count,
    }
  }

  private async queryUserSongs(
    userId: string,
    options: {
      category?: SongCategory
      status?: SongStatus
      isActive?: boolean
      limit?: number
      exclusiveStartKey?: any
      sortOrder?: 'asc' | 'desc'
    }
  ): Promise<PaginatedResult<APISong>> {
    const { category, status, isActive, limit = 20, exclusiveStartKey, sortOrder = 'desc' } = options

    const result = await dynamoDBConnection.query({
      TableName: this.tableName,
      IndexName: 'GSI2-UserIndex',
      KeyConditionExpression: 'GSI2PK = :userPK',
      ExpressionAttributeValues: {
        ':userPK': `USER#${userId}`,
      },
      ScanIndexForward: sortOrder === 'asc',
      Limit: limit,
      ExclusiveStartKey: exclusiveStartKey,
      ...buildSongFilterExpression({ category, status, isActive }),
    })

    const songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

    return {
      items: songs,
      lastEvaluatedKey: result.LastEvaluatedKey,
      hasMore: !!result.LastEvaluatedKey,
      totalCount: result.Count,
    }
  }

  private async performTextSearch(
    searchTerm: string,
    options: {
      limit?: number
      exclusiveStartKey?: any
      sortOrder?: 'asc' | 'desc'
    }
  ): Promise<PaginatedResult<APISong>> {
    const { limit = 20, exclusiveStartKey } = options

    // Optimize scan for better performance within free tier limits
    const scanLimit = Math.min(limit * 3, 100) // Limit scan to stay within free tier
    
    // Since DynamoDB contains() is case-sensitive, we'll scan all active songs
    // and filter in application code for better search experience
    const result = await dynamoDBConnection.scan({
      TableName: this.tableName,
      FilterExpression: '#isActive = :isActive',
      ExpressionAttributeNames: {
        '#isActive': 'isActive',
      },
      ExpressionAttributeValues: {
        ':isActive': true,
      },
      Limit: scanLimit,
      ExclusiveStartKey: exclusiveStartKey,
      // Use consistent reads only when necessary to save RCU
      ConsistentRead: false,
    })
    
    // Track DynamoDB usage
    this.trackDynamoUsage('scan', result.Items?.length || 0)

    let songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

    // Filter by search term (case-insensitive)
    songs = songs.filter((song: APISong) => this.matchesSearchTerm(song, searchTerm))

    // Sort by relevance and date
    songs = this.sortByRelevance(songs, searchTerm)

    return {
      items: songs.slice(0, limit),
      lastEvaluatedKey: result.LastEvaluatedKey,
      hasMore: songs.length > limit || !!result.LastEvaluatedKey,
      totalCount: songs.length,
    }
  }

  private async performAdminTextSearch(
    searchTerm: string,
    options: {
      limit?: number
      exclusiveStartKey?: any
      sortOrder?: 'asc' | 'desc'
      category?: string
      includeInactive?: boolean
    }
  ): Promise<PaginatedResult<APISong>> {
    const { limit = 20, exclusiveStartKey, category, includeInactive = true } = options

    // Optimize scan for better performance within free tier limits
    const scanLimit = Math.min(limit * 3, 150) // Slightly higher limit for admin searches
    
    // Build filter expression for admin search
    const filterConditions: string[] = []
    const attributeNames: Record<string, string> = {}
    const attributeValues: Record<string, any> = {}

    // Admin can search all songs or only active ones
    if (!includeInactive) {
      attributeNames['#isActive'] = 'isActive'
      attributeValues[':isActive'] = true
      filterConditions.push('#isActive = :isActive')
    }

    // Add category filter if specified
    if (category && category !== 'All Categories') {
      attributeNames['#category'] = 'category'
      attributeValues[':category'] = category
      filterConditions.push('#category = :category')
    }

    const scanParams: any = {
      TableName: this.tableName,
      Limit: scanLimit,
      ExclusiveStartKey: exclusiveStartKey,
      // Use consistent reads only when necessary to save RCU
      ConsistentRead: false,
    }

    // Add filter expression if we have conditions
    if (filterConditions.length > 0) {
      scanParams.FilterExpression = filterConditions.join(' AND ')
      scanParams.ExpressionAttributeNames = attributeNames
      scanParams.ExpressionAttributeValues = attributeValues
    }

    const result = await dynamoDBConnection.scan(scanParams)
    
    // Track DynamoDB usage
    this.trackDynamoUsage('scan', result.Items?.length || 0)

    let songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

    // Filter by search term (case-insensitive)
    songs = songs.filter((song: APISong) => this.matchesSearchTerm(song, searchTerm))

    // Sort by relevance and date
    songs = this.sortByRelevance(songs, searchTerm)

    return {
      items: songs.slice(0, limit),
      lastEvaluatedKey: result.LastEvaluatedKey,
      hasMore: songs.length > limit || !!result.LastEvaluatedKey,
      totalCount: songs.length,
    }
  }

  private async performComplexSearch(options: AdvancedSearchOptions): Promise<PaginatedResult<APISong>> {
    // Implementation for complex search with multiple filters
    // This would use scan with comprehensive filter expressions
    const { limit = 20, exclusiveStartKey, isActive = true } = options

    // For now, just return all active songs - full implementation would handle all options
    const result = await dynamoDBConnection.scan({
      TableName: this.tableName,
      FilterExpression: '#isActive = :isActive',
      ExpressionAttributeNames: {
        '#isActive': 'isActive',
      },
      ExpressionAttributeValues: {
        ':isActive': isActive,
      },
      Limit: limit,
      ExclusiveStartKey: exclusiveStartKey,
    })

    const songs = result.Items?.map((item: DynamoSongItem) => dynamoItemToAPISong(item)) || []

    return {
      items: songs,
      lastEvaluatedKey: result.LastEvaluatedKey,
      hasMore: !!result.LastEvaluatedKey,
      totalCount: result.Count,
    }
  }

  private async applyAdvancedFilters(
    results: PaginatedResult<APISong>,
    options: AdvancedSearchOptions
  ): Promise<PaginatedResult<APISong>> {
    // Apply additional filtering and sorting that couldn't be done at the database level
    let filteredSongs = results.items

    // Apply content type filters
    if (options.hasAudio !== undefined) {
      filteredSongs = filteredSongs.filter(song => 
        options.hasAudio ? !!song.songFileUrl : !song.songFileUrl
      )
    }

    if (options.hasVideo !== undefined) {
      filteredSongs = filteredSongs.filter(song => 
        options.hasVideo ? !!song.youtubeUrl : !song.youtubeUrl
      )
    }

    if (options.hasLyrics !== undefined) {
      filteredSongs = filteredSongs.filter(song => 
        options.hasLyrics ? !!(song.lyricsFileUrl || song.lyrics || song.lyricsImages) : 
        !(song.lyricsFileUrl || song.lyrics || song.lyricsImages)
      )
    }

    // Apply date range filter
    if (options.dateRange) {
      const { start, end } = options.dateRange
      filteredSongs = filteredSongs.filter(song => {
        const songDate = new Date(song.createdAt)
        return songDate >= start && songDate <= end
      })
    }

    // Apply tag filters
    if (options.tags && options.tags.length > 0) {
      filteredSongs = filteredSongs.filter(song =>
        options.tags!.some(tag => 
          song.tags.some(songTag => songTag.toLowerCase().includes(tag.toLowerCase()))
        )
      )
    }

    return {
      ...results,
      items: filteredSongs,
      totalCount: filteredSongs.length,
    }
  }

  private async calculateSearchStats(
    results: PaginatedResult<APISong>,
    executionTime: number,
    queryType: 'scan' | 'query' | 'batch'
  ): Promise<SearchStats> {
    const categoryBreakdown: Record<string, number> = {}
    const statusBreakdown: Record<string, number> = {}

    results.items.forEach(song => {
      categoryBreakdown[song.category] = (categoryBreakdown[song.category] || 0) + 1
      statusBreakdown[song.status] = (statusBreakdown[song.status] || 0) + 1
    })

    return {
      totalResults: results.totalCount || results.items.length,
      categoryBreakdown,
      statusBreakdown,
      executionTime,
      queryType,
    }
  }

  private matchesSearchTerm(song: APISong, searchTerm: string): boolean {
    const term = searchTerm.toLowerCase().trim()
    if (!term) return true
    
    return (
      song.title.toLowerCase().includes(term) ||
      (song.titleKannada && song.titleKannada.toLowerCase().includes(term)) ||
      (song.description && song.description.toLowerCase().includes(term)) ||
      song.tags.some(tag => tag.toLowerCase().includes(term))
    )
  }

  private sortByRelevance(songs: APISong[], searchTerm: string): APISong[] {
    return songs.sort((a, b) => {
      const scoreA = this.calculateRelevanceScore(a, searchTerm)
      const scoreB = this.calculateRelevanceScore(b, searchTerm)
      
      if (scoreA !== scoreB) {
        return scoreB - scoreA // Higher score first
      }
      
      // If same relevance, sort by creation date (newest first)
      const dateA = new Date(a.createdAt).getTime()
      const dateB = new Date(b.createdAt).getTime()
      return dateB - dateA
    })
  }

  private calculateRelevanceScore(song: APISong, searchTerm: string): number {
    const term = searchTerm.toLowerCase().trim()
    if (!term) return 0
    
    let score = 0

    // Exact title match (highest weight)
    if (song.title.toLowerCase() === term) {
      score += 100
    } else if (song.title.toLowerCase().includes(term)) {
      score += 50
      // Bonus for starting with search term
      if (song.title.toLowerCase().startsWith(term)) {
        score += 25
      }
      // Bonus for word boundary matches
      const titleWords = song.title.toLowerCase().split(/\s+/)
      if (titleWords.some(word => word === term)) {
        score += 15
      }
    }

    // Kannada title match (high weight)
    if (song.titleKannada) {
      if (song.titleKannada.toLowerCase() === term) {
        score += 80
      } else if (song.titleKannada.toLowerCase().includes(term)) {
        score += 40
        if (song.titleKannada.toLowerCase().startsWith(term)) {
          score += 20
        }
      }
    }

    // Description match (medium weight)
    if (song.description && song.description.toLowerCase().includes(term)) {
      score += 15
      // Bonus for word boundary matches in description
      const descWords = song.description.toLowerCase().split(/\s+/)
      if (descWords.some(word => word === term)) {
        score += 10
      }
    }

    // Tags match (medium weight)
    const matchingTags = song.tags.filter(tag => tag.toLowerCase().includes(term))
    score += matchingTags.length * 8
    
    // Bonus for exact tag matches
    const exactTagMatches = song.tags.filter(tag => tag.toLowerCase() === term)
    score += exactTagMatches.length * 12

    // Category match (low weight)
    if (song.category.toLowerCase().includes(term)) {
      score += 5
    }

    // Penalty for very long titles (prefer more specific matches)
    if (song.title.length > 50) {
      score *= 0.9
    }

    return score
  }

  private countTagMatches(songTags: string[], searchTags: string[]): number {
    return searchTags.filter(searchTag => 
      songTags.some(songTag => songTag.toLowerCase().includes(searchTag.toLowerCase()))
    ).length
  }
}

// Export singleton instance
export const dynamoDBSearchService = new DynamoDBSearchService()
export default dynamoDBSearchService