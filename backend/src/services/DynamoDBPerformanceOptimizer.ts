import { QueryCommandInput, ScanCommandInput } from '@aws-sdk/lib-dynamodb'
import { dynamoDBConnection } from './DynamoDBService'

export interface QueryOptimizationResult {
  optimizedQuery: QueryCommandInput | ScanCommandInput
  estimatedRCU: number
  recommendations: string[]
  queryType: 'query' | 'scan'
  useGSI: boolean
  gsiName?: string
}

export interface PerformanceMetrics {
  queryExecutionTime: number
  itemsReturned: number
  itemsScanned: number
  consumedCapacity?: number
  lastEvaluatedKey?: any
  efficiency: number // itemsReturned / itemsScanned
}

export interface CacheConfig {
  ttl: number
  maxSize: number
  enabled: boolean
}

export interface QueryCache {
  key: string
  result: any
  timestamp: number
  ttl: number
  hitCount: number
}

/**
 * DynamoDB Performance Optimizer
 * 
 * Provides query optimization, caching, and performance monitoring
 * for DynamoDB operations to stay within free tier limits while
 * maximizing performance.
 */
export class DynamoDBPerformanceOptimizer {
  private queryCache = new Map<string, QueryCache>()
  private performanceMetrics = new Map<string, PerformanceMetrics[]>()
  
  // Cache configuration
  private cacheConfig: CacheConfig = {
    ttl: 5 * 60 * 1000, // 5 minutes
    maxSize: 200, // Maximum cached queries
    enabled: true
  }
  
  // Free tier tracking
  private freeTierUsage = {
    readCapacityUnits: 0,
    writeCapacityUnits: 0,
    lastReset: Date.now(),
    monthlyLimit: 25 * 60 * 60 * 24 * 30 // 25 RCU/WCU per second for a month
  }

  /**
   * Optimize a query for better performance and free tier efficiency
   */
  optimizeQuery(
    operation: 'query' | 'scan',
    params: QueryCommandInput | ScanCommandInput,
    context?: {
      expectedResultSize?: number
      frequentlyAccessed?: boolean
      category?: string
      userId?: string
    }
  ): QueryOptimizationResult {
    const recommendations: string[] = []
    let optimizedQuery = { ...params }
    let estimatedRCU = 1
    let useGSI = false
    let gsiName: string | undefined

    // Optimize based on operation type and context
    if (operation === 'scan') {
      const scanOptimization = this.optimizeScanOperation(params as ScanCommandInput, context)
      optimizedQuery = scanOptimization.optimizedQuery
      recommendations.push(...scanOptimization.recommendations)
      estimatedRCU = scanOptimization.estimatedRCU
      
      // Check if we can convert scan to query
      if (context?.category) {
        const queryConversion = this.convertScanToQuery(params as ScanCommandInput, context)
        if (queryConversion.canConvert && queryConversion.queryParams) {
          operation = 'query'
          optimizedQuery = queryConversion.queryParams
          useGSI = true
          gsiName = 'GSI1-CategoryIndex'
          recommendations.push('Converted scan to GSI query for better performance')
          estimatedRCU = Math.max(1, Math.ceil(estimatedRCU / 3)) // Queries are more efficient
        }
      }
    } else {
      const queryOptimization = this.optimizeQueryOperation(params as QueryCommandInput, context)
      optimizedQuery = queryOptimization.optimizedQuery
      recommendations.push(...queryOptimization.recommendations)
      estimatedRCU = queryOptimization.estimatedRCU
      useGSI = queryOptimization.useGSI
      gsiName = queryOptimization.gsiName
    }

    // Add general optimization recommendations
    if (!optimizedQuery.Limit || optimizedQuery.Limit > 50) {
      optimizedQuery.Limit = Math.min(optimizedQuery.Limit || 100, 50)
      recommendations.push('Limited result set to 50 items for better performance')
    }

    // Disable consistent reads for better performance (unless explicitly needed)
    if (optimizedQuery.ConsistentRead !== false) {
      optimizedQuery.ConsistentRead = false
      recommendations.push('Using eventually consistent reads for better performance')
    }

    // Add projection expression if not present to reduce data transfer
    if (!optimizedQuery.ProjectionExpression && context && typeof context.expectedResultSize === 'string' && context.expectedResultSize === 'small') {
      optimizedQuery.ProjectionExpression = 'PK, SK, title, category, #status, isActive, createdAt'
      optimizedQuery.ExpressionAttributeNames = {
        ...optimizedQuery.ExpressionAttributeNames,
        '#status': 'status'
      }
      recommendations.push('Added projection expression to reduce data transfer')
    }

    return {
      optimizedQuery,
      estimatedRCU,
      recommendations,
      queryType: operation,
      useGSI,
      gsiName
    }
  }

  /**
   * Execute an optimized query with caching and performance tracking
   */
  async executeOptimizedQuery(
    operation: 'query' | 'scan',
    params: QueryCommandInput | ScanCommandInput,
    cacheKey?: string,
    context?: any
  ): Promise<{
    result: any
    metrics: PerformanceMetrics
    fromCache: boolean
  }> {
    const startTime = Date.now()
    
    // Check cache first
    if (cacheKey && this.cacheConfig.enabled) {
      const cachedResult = this.getCachedResult(cacheKey)
      if (cachedResult) {
        return {
          result: cachedResult,
          metrics: {
            queryExecutionTime: Date.now() - startTime,
            itemsReturned: cachedResult.Items?.length || 0,
            itemsScanned: cachedResult.Items?.length || 0,
            efficiency: 1.0
          },
          fromCache: true
        }
      }
    }

    // Optimize the query
    const optimization = this.optimizeQuery(operation, params, context)
    
    // Execute the optimized query
    let result: any
    try {
      if (optimization.queryType === 'query') {
        result = await dynamoDBConnection.query(optimization.optimizedQuery as QueryCommandInput)
      } else {
        result = await dynamoDBConnection.scan(optimization.optimizedQuery as ScanCommandInput)
      }
    } catch (error) {
      throw new Error(`Optimized ${optimization.queryType} failed: ${(error as Error).message}`)
    }

    const executionTime = Date.now() - startTime
    
    // Calculate performance metrics
    const metrics: PerformanceMetrics = {
      queryExecutionTime: executionTime,
      itemsReturned: result.Items?.length || 0,
      itemsScanned: result.ScannedCount || result.Items?.length || 0,
      consumedCapacity: result.ConsumedCapacity?.CapacityUnits,
      lastEvaluatedKey: result.LastEvaluatedKey,
      efficiency: result.ScannedCount ? (result.Items?.length || 0) / result.ScannedCount : 1.0
    }

    // Track performance metrics
    this.trackPerformanceMetrics(cacheKey || 'unknown', metrics)
    
    // Update free tier usage tracking
    this.updateFreeTierUsage(metrics.consumedCapacity || optimization.estimatedRCU)

    // Cache the result if caching is enabled
    if (cacheKey && this.cacheConfig.enabled && metrics.itemsReturned > 0) {
      this.setCachedResult(cacheKey, result)
    }

    return {
      result,
      metrics,
      fromCache: false
    }
  }

  /**
   * Optimize scan operations
   */
  private optimizeScanOperation(
    params: ScanCommandInput,
    context?: any
  ): {
    optimizedQuery: ScanCommandInput
    recommendations: string[]
    estimatedRCU: number
  } {
    const recommendations: string[] = []
    const optimizedQuery = { ...params }
    let estimatedRCU = 5 // Base estimate for scan

    // Use parallel scanning for large datasets
    if (!params.Segment && context?.expectedResultSize === 'large') {
      optimizedQuery.TotalSegments = 4
      optimizedQuery.Segment = 0
      recommendations.push('Consider using parallel scanning for large datasets')
      estimatedRCU *= 0.7 // Parallel scans can be more efficient
    }

    // Optimize filter expressions
    if (params.FilterExpression) {
      const filterOptimization = this.optimizeFilterExpression(params.FilterExpression)
      if (filterOptimization.optimized !== params.FilterExpression) {
        optimizedQuery.FilterExpression = filterOptimization.optimized
        recommendations.push('Optimized filter expression for better performance')
      }
    }

    // Estimate RCU based on expected scan size
    if (context?.expectedResultSize === 'small') {
      estimatedRCU = 2
    } else if (context?.expectedResultSize === 'large') {
      estimatedRCU = 10
    }

    return {
      optimizedQuery,
      recommendations,
      estimatedRCU
    }
  }

  /**
   * Optimize query operations
   */
  private optimizeQueryOperation(
    params: QueryCommandInput,
    context?: any
  ): {
    optimizedQuery: QueryCommandInput
    recommendations: string[]
    estimatedRCU: number
    useGSI: boolean
    gsiName?: string
  } {
    const recommendations: string[] = []
    const optimizedQuery = { ...params }
    let estimatedRCU = 2 // Base estimate for query
    let useGSI = !!params.IndexName
    let gsiName = params.IndexName

    // Optimize sort key conditions
    if (params.KeyConditionExpression && !params.KeyConditionExpression.includes('AND')) {
      recommendations.push('Consider adding sort key condition for more efficient queries')
    }

    // Use appropriate GSI based on context
    if (context?.category && !params.IndexName) {
      optimizedQuery.IndexName = 'GSI1-CategoryIndex'
      useGSI = true
      gsiName = 'GSI1-CategoryIndex'
      recommendations.push('Using category GSI for efficient category-based queries')
      estimatedRCU = 1 // GSI queries are typically more efficient
    }

    if (context?.userId && !params.IndexName) {
      optimizedQuery.IndexName = 'GSI2-UserIndex'
      useGSI = true
      gsiName = 'GSI2-UserIndex'
      recommendations.push('Using user GSI for efficient user-based queries')
      estimatedRCU = 1
    }

    return {
      optimizedQuery,
      recommendations,
      estimatedRCU,
      useGSI,
      gsiName
    }
  }

  /**
   * Convert scan to query when possible
   */
  private convertScanToQuery(
    scanParams: ScanCommandInput,
    context: any
  ): {
    canConvert: boolean
    queryParams?: QueryCommandInput
  } {
    // Check if we can convert category-based scan to GSI query
    if (context.category && context.category !== 'All Categories') {
      const queryParams: QueryCommandInput = {
        TableName: scanParams.TableName,
        IndexName: 'GSI1-CategoryIndex',
        KeyConditionExpression: 'GSI1PK = :categoryPK',
        ExpressionAttributeValues: {
          ':categoryPK': `CATEGORY#${context.category}`,
          ...scanParams.ExpressionAttributeValues
        },
        FilterExpression: scanParams.FilterExpression,
        ExpressionAttributeNames: scanParams.ExpressionAttributeNames,
        Limit: scanParams.Limit,
        ExclusiveStartKey: scanParams.ExclusiveStartKey,
        ProjectionExpression: scanParams.ProjectionExpression,
        ScanIndexForward: false // Newest first
      }

      return {
        canConvert: true,
        queryParams
      }
    }

    // Check if we can convert user-based scan to GSI query
    if (context.userId) {
      const queryParams: QueryCommandInput = {
        TableName: scanParams.TableName,
        IndexName: 'GSI2-UserIndex',
        KeyConditionExpression: 'GSI2PK = :userPK',
        ExpressionAttributeValues: {
          ':userPK': `USER#${context.userId}`,
          ...scanParams.ExpressionAttributeValues
        },
        FilterExpression: scanParams.FilterExpression,
        ExpressionAttributeNames: scanParams.ExpressionAttributeNames,
        Limit: scanParams.Limit,
        ExclusiveStartKey: scanParams.ExclusiveStartKey,
        ProjectionExpression: scanParams.ProjectionExpression,
        ScanIndexForward: false
      }

      return {
        canConvert: true,
        queryParams
      }
    }

    return { canConvert: false }
  }

  /**
   * Optimize filter expressions for better performance
   */
  private optimizeFilterExpression(filterExpression: string): {
    optimized: string
    improvements: string[]
  } {
    const improvements: string[] = []
    let optimized = filterExpression

    // Move most selective conditions first
    if (optimized.includes('isActive') && !optimized.startsWith('#isActive')) {
      // Move isActive to the beginning as it's highly selective
      const parts = optimized.split(' AND ')
      const isActivePart = parts.find(part => part.includes('isActive'))
      if (isActivePart) {
        const otherParts = parts.filter(part => !part.includes('isActive'))
        optimized = [isActivePart, ...otherParts].join(' AND ')
        improvements.push('Moved highly selective isActive condition first')
      }
    }

    return { optimized, improvements }
  }

  /**
   * Cache management methods
   */

  private getCachedResult(cacheKey: string): any | null {
    const cached = this.queryCache.get(cacheKey)
    if (!cached) {
      return null
    }

    // Check if cache entry has expired
    if (Date.now() - cached.timestamp > cached.ttl) {
      this.queryCache.delete(cacheKey)
      return null
    }

    // Update hit count
    cached.hitCount++
    return cached.result
  }

  private setCachedResult(cacheKey: string, result: any): void {
    // Implement LRU eviction if cache is full
    if (this.queryCache.size >= this.cacheConfig.maxSize) {
      // Find least recently used entry
      let oldestKey = ''
      let oldestTime = Date.now()
      
      for (const [key, cache] of this.queryCache.entries()) {
        if (cache.timestamp < oldestTime) {
          oldestTime = cache.timestamp
          oldestKey = key
        }
      }
      
      if (oldestKey) {
        this.queryCache.delete(oldestKey)
      }
    }

    this.queryCache.set(cacheKey, {
      key: cacheKey,
      result: { ...result }, // Clone to avoid mutations
      timestamp: Date.now(),
      ttl: this.cacheConfig.ttl,
      hitCount: 0
    })
  }

  /**
   * Performance tracking methods
   */
  private trackPerformanceMetrics(queryKey: string, metrics: PerformanceMetrics): void {
    if (!this.performanceMetrics.has(queryKey)) {
      this.performanceMetrics.set(queryKey, [])
    }

    const queryMetrics = this.performanceMetrics.get(queryKey)!
    queryMetrics.push(metrics)

    // Keep only last 100 metrics per query to prevent memory bloat
    if (queryMetrics.length > 100) {
      queryMetrics.splice(0, queryMetrics.length - 100)
    }
  }

  private updateFreeTierUsage(consumedRCU: number): void {
    // Reset monthly counters if needed
    const now = Date.now()
    const monthsSinceReset = (now - this.freeTierUsage.lastReset) / (30 * 24 * 60 * 60 * 1000)
    
    if (monthsSinceReset >= 1) {
      this.freeTierUsage.readCapacityUnits = 0
      this.freeTierUsage.writeCapacityUnits = 0
      this.freeTierUsage.lastReset = now
    }

    this.freeTierUsage.readCapacityUnits += consumedRCU
  }

  /**
   * Get performance analytics
   */
  getPerformanceAnalytics(): {
    cacheStats: {
      size: number
      hitRate: number
      topQueries: Array<{ key: string; hitCount: number }>
    }
    freeTierUsage: {
      readCapacityUnits: number
      percentageUsed: number
      daysRemaining: number
    }
    queryPerformance: {
      averageExecutionTime: number
      averageEfficiency: number
      slowestQueries: Array<{ key: string; avgTime: number }>
    }
    recommendations: string[]
  } {
    // Calculate cache hit rate
    let totalHits = 0
    let totalQueries = 0
    const topQueries: Array<{ key: string; hitCount: number }> = []

    for (const [key, cache] of this.queryCache.entries()) {
      totalHits += cache.hitCount
      totalQueries += cache.hitCount + 1 // +1 for the initial miss
      topQueries.push({ key: key.substring(0, 20) + '...', hitCount: cache.hitCount })
    }

    topQueries.sort((a, b) => b.hitCount - a.hitCount)

    // Calculate query performance
    let totalExecutionTime = 0
    let totalEfficiency = 0
    let queryCount = 0
    const slowestQueries: Array<{ key: string; avgTime: number }> = []

    for (const [key, metrics] of this.performanceMetrics.entries()) {
      const avgTime = metrics.reduce((sum, m) => sum + m.queryExecutionTime, 0) / metrics.length
      const avgEfficiency = metrics.reduce((sum, m) => sum + m.efficiency, 0) / metrics.length
      
      totalExecutionTime += avgTime
      totalEfficiency += avgEfficiency
      queryCount++
      
      slowestQueries.push({ key: key.substring(0, 20) + '...', avgTime })
    }

    slowestQueries.sort((a, b) => b.avgTime - a.avgTime)

    // Generate recommendations
    const recommendations: string[] = []
    const hitRate = totalQueries > 0 ? (totalHits / totalQueries) * 100 : 0
    const freeTierPercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimit) * 100

    if (hitRate < 30) {
      recommendations.push('Low cache hit rate. Consider increasing cache TTL or size.')
    }

    if (freeTierPercent > 80) {
      recommendations.push('Approaching free tier limit. Consider optimizing queries or implementing more aggressive caching.')
    }

    if (queryCount > 0 && totalExecutionTime / queryCount > 1000) {
      recommendations.push('High average query execution time. Consider using GSI queries instead of scans.')
    }

    if (queryCount > 0 && totalEfficiency / queryCount < 0.5) {
      recommendations.push('Low query efficiency. Consider adding more specific filter conditions.')
    }

    return {
      cacheStats: {
        size: this.queryCache.size,
        hitRate: Math.round(hitRate * 100) / 100,
        topQueries: topQueries.slice(0, 5)
      },
      freeTierUsage: {
        readCapacityUnits: this.freeTierUsage.readCapacityUnits,
        percentageUsed: Math.round(freeTierPercent * 100) / 100,
        daysRemaining: Math.max(0, 30 - Math.floor((Date.now() - this.freeTierUsage.lastReset) / (24 * 60 * 60 * 1000)))
      },
      queryPerformance: {
        averageExecutionTime: queryCount > 0 ? Math.round(totalExecutionTime / queryCount) : 0,
        averageEfficiency: queryCount > 0 ? Math.round((totalEfficiency / queryCount) * 100) / 100 : 0,
        slowestQueries: slowestQueries.slice(0, 5)
      },
      recommendations
    }
  }

  /**
   * Clear all caches and reset metrics
   */
  clearCaches(): void {
    this.queryCache.clear()
    this.performanceMetrics.clear()
  }

  /**
   * Update cache configuration
   */
  updateCacheConfig(config: Partial<CacheConfig>): void {
    this.cacheConfig = { ...this.cacheConfig, ...config }
  }

  /**
   * Get cache configuration
   */
  getCacheConfig(): CacheConfig {
    return { ...this.cacheConfig }
  }
}

// Export singleton instance
export const dynamoDBPerformanceOptimizer = new DynamoDBPerformanceOptimizer()
export default dynamoDBPerformanceOptimizer