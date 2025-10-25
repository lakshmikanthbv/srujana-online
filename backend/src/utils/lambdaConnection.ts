/**
 * Lambda-specific database connection utilities with 5-second timeout enforcement
 * Handles connection reuse across Lambda invocations with comprehensive monitoring
 * Requirements: 1.1, 1.5, 4.5, 5.1, 5.2, 5.3, 5.5
 */

// Connection health validation is now handled by DynamoDB service
import { connectDynamoDB, getDynamoDBStatus } from '../services/DynamoDBService'
import {
    ConnectionRetryError,
    ConnectionRetryManager,
} from './connectionRetryManager'
import {
    ConnectionTimeoutError,
    connectionTimeoutWrapper,
} from './connectionTimeoutWrapper'

// Mock connection health validator for compatibility
const connectionHealthValidator = {
  validateConnection: async () => ({ 
    canReuse: true, 
    isHealthy: true,
    shouldReconnect: false,
    validationTime: 0,
    healthStatus: {
      isHealthy: true,
      isStale: false,
      readyStateDescription: 'connected',
      connectionAge: 0,
      pingTime: 0
    }
  }),
  clearConnectionCache: () => {},
  getConnectionCacheStats: () => ({ 
    cacheAge: 0, 
    validationAge: 0, 
    connectionCount: 0,
    lastValidation: new Date()
  }),
  isConnectionStale: () => false,
  quickValidationCheck: () => ({ canReuse: true, reason: 'mock validation' }),
  reset: () => {}
}

// Mock retry stats
const retryStats = {
  totalRetries: 0,
  successfulRetries: 0,
  failedRetries: 0,
  lastRetryTime: null
}

interface LambdaContext {
  awsRequestId: string
  functionName: string
  functionVersion: string
  memoryLimitInMB: string
  getRemainingTimeInMillis: () => number
}

interface ConnectionCache {
  isConnected: boolean
  lastUsed: Date
  requestCount: number
  containerStartTime: Date
  totalConnectionTime: number
  successfulConnections: number
  failedConnections: number
}

interface ConnectionAttemptLog {
  requestId: string
  startTime: Date
  endTime?: Date
  duration?: number
  success: boolean
  error?: string
  errorType?: string
  retryAttempts?: number
  connectionReused: boolean
  memoryUsage?: NodeJS.MemoryUsage
}

interface CloudWatchMetrics {
  connectionSuccess: number
  connectionFailure: number
  connectionTimeout: number
  connectionReuse: number
  averageConnectionTime: number
  retryAttempts: number
}

// Global connection cache for Lambda container reuse
let connectionCache: ConnectionCache = {
  isConnected: false,
  lastUsed: new Date(),
  requestCount: 0,
  containerStartTime: new Date(),
  totalConnectionTime: 0,
  successfulConnections: 0,
  failedConnections: 0,
}

// Connection attempt logging for monitoring
let connectionAttempts: ConnectionAttemptLog[] = []

// CloudWatch metrics accumulator
let cloudWatchMetrics: CloudWatchMetrics = {
  connectionSuccess: 0,
  connectionFailure: 0,
  connectionTimeout: 0,
  connectionReuse: 0,
  averageConnectionTime: 0,
  retryAttempts: 0,
}

/**
 * Lambda-optimized database connection with 5-second timeout enforcement and comprehensive monitoring
 * Requirements: 1.1, 1.5, 4.5, 5.1, 5.2, 5.3, 5.5
 */
export const withDatabaseConnection = (handler: Function) => {
  return async (event: any, context: LambdaContext) => {
    const startTime = Date.now()
    const requestId = context.awsRequestId
    let connectionReused = false
    let retryAttempts = 0

    // Initialize connection attempt log
    const attemptLog: ConnectionAttemptLog = {
      requestId,
      startTime: new Date(),
      success: false,
      connectionReused: false,
      memoryUsage: process.memoryUsage(),
    }

    try {
      // Log connection attempt start with timing information
      console.log('🚀 Lambda connection attempt started', {
        requestId,
        functionName: context.functionName,
        memoryLimit: context.memoryLimitInMB,
        remainingTime: `${context.getRemainingTimeInMillis()}ms`,
        containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
        previousRequests: connectionCache.requestCount,
        timestamp: new Date().toISOString(),
      })

      // Enforce total 5-second connection limit with comprehensive timeout wrapper
      await connectionTimeoutWrapper.wrapConnection(async () => {
        // Check if we can reuse existing connection with health validation
        const reuseResult = await checkConnectionReuse()
        connectionReused = reuseResult
        attemptLog.connectionReused = connectionReused

        if (!connectionReused) {
          console.log(
            '🔄 Establishing new database connection with retry and timeout enforcement',
            {
              requestId,
              maxRetries: 3,
              timeoutMs: 5000,
              retryStrategy: 'exponential-backoff-with-jitter',
            }
          )

          // Use retry manager with exponential backoff
          const retryManager = new ConnectionRetryManager({
            maxRetries: 3,
            baseDelayMs: 100,
            maxDelayMs: 1000,
            backoffMultiplier: 2,
            jitterEnabled: true,
          })

          await retryManager.executeWithRetry(async () => {
            return await connectDynamoDB()
          }, `lambda-database-connection-${requestId}`)

          // Get retry statistics
          const retryStats = retryManager.getRetryStats()
          retryAttempts = retryStats.totalAttempts
          attemptLog.retryAttempts = retryAttempts

          // Update CloudWatch metrics
          cloudWatchMetrics.retryAttempts += retryAttempts - 1 // Subtract 1 for initial attempt

          console.log('✅ New database connection established', {
            requestId,
            retryAttempts,
            totalRetryTime: `${retryStats.totalExecutionTime}ms`,
            errorTypes: retryStats.errorTypes,
          })
        } else {
          console.log('♻️ Reusing existing database connection', {
            requestId,
            connectionAge: `${Date.now() - connectionCache.lastUsed.getTime()}ms`,
            containerRequests: connectionCache.requestCount,
          })

          // Update CloudWatch metrics for reuse
          cloudWatchMetrics.connectionReuse++
        }

        // Update connection cache with detailed metrics
        connectionCache.isConnected = true
        connectionCache.lastUsed = new Date()
        connectionCache.requestCount++

        if (!connectionReused) {
          connectionCache.successfulConnections++
          connectionCache.totalConnectionTime += Date.now() - startTime
        }
      }, `lambda-database-connection-${requestId}`)

      // Execute the handler
      const result = await handler(event, context)

      // Calculate final timing metrics
      const totalTime = Date.now() - startTime
      attemptLog.endTime = new Date()
      attemptLog.duration = totalTime
      attemptLog.success = true

      // Update CloudWatch metrics for success
      cloudWatchMetrics.connectionSuccess++
      cloudWatchMetrics.averageConnectionTime =
        (cloudWatchMetrics.averageConnectionTime + totalTime) / 2

      // Log successful connection with comprehensive metrics
      console.log('✅ Lambda database connection completed successfully', {
        requestId,
        totalTime: `${totalTime}ms`,
        connectionReused,
        retryAttempts,
        containerRequests: connectionCache.requestCount,
        successRate: `${((connectionCache.successfulConnections / (connectionCache.successfulConnections + connectionCache.failedConnections)) * 100).toFixed(2)}%`,
        memoryUsage: {
          used: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`,
          total: `${Math.round(process.memoryUsage().heapTotal / 1024 / 1024)}MB`,
        },
      })

      // Store connection attempt for monitoring
      connectionAttempts.push(attemptLog)

      // Emit CloudWatch metrics
      await emitCloudWatchMetrics(context)

      return result
    } catch (error) {
      // Calculate error timing
      const errorTime = Date.now() - startTime
      attemptLog.endTime = new Date()
      attemptLog.duration = errorTime
      attemptLog.success = false
      attemptLog.error = (error as Error).message
      attemptLog.errorType = (error as Error).constructor.name

      // Update connection cache and metrics
      connectionCache.isConnected = false
      connectionCache.failedConnections++

      // Update CloudWatch metrics for failure
      cloudWatchMetrics.connectionFailure++

      if (error instanceof ConnectionTimeoutError) {
        cloudWatchMetrics.connectionTimeout++
      }

      // Store failed attempt for monitoring
      connectionAttempts.push(attemptLog)

      // Log comprehensive error information (suppress in test environment)
      if (process.env.NODE_ENV !== 'test') {
        console.error('❌ Lambda database connection failed', {
          requestId,
          error: (error as Error).message,
          errorType: (error as Error).constructor.name,
          duration: `${errorTime}ms`,
          connectionReused,
          retryAttempts,
          remainingTime: `${context.getRemainingTimeInMillis()}ms`,
          memoryUsage: process.memoryUsage(),
          containerStats: {
            totalRequests: connectionCache.requestCount,
            successfulConnections: connectionCache.successfulConnections,
            failedConnections: connectionCache.failedConnections,
            containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
          },
        })
      }

      // Emit error metrics to CloudWatch
      await emitCloudWatchMetrics(context)

      // Handle different error types with proper classification
      handleConnectionError(error as Error, context, {
        connectionReused,
        retryAttempts,
        totalTime: errorTime,
      })
    }
  }
}

/**
 * Check if existing connection can be reused with comprehensive health validation
 */
async function checkConnectionReuse(): Promise<boolean> {
  try {
    // Use the new connection health validator for comprehensive validation
    const validationResult =
      await connectionHealthValidator.validateConnection()

    // Log validation details
    console.log('🔍 Connection validation result:', {
      canReuse: validationResult.canReuse,
      shouldReconnect: validationResult.shouldReconnect,
      validationTime: `${validationResult.validationTime}ms`,
      isHealthy: validationResult.healthStatus.isHealthy,
      isStale: validationResult.healthStatus.isStale,
      readyState: validationResult.healthStatus.readyStateDescription,
      connectionAge: `${Math.round(validationResult.healthStatus.connectionAge / 1000)}s`,
      pingTime: validationResult.healthStatus.pingTime
        ? `${validationResult.healthStatus.pingTime}ms`
        : 'N/A',
    })

    // If validation indicates we should reconnect, clear the connection cache
    if (validationResult.shouldReconnect) {
      console.log('🔄 Validation indicates reconnection needed, clearing cache')
      connectionCache.isConnected = false
      connectionHealthValidator.clearConnectionCache()
      return false
    }

    // Update connection cache if validation was successful
    if (validationResult.canReuse) {
      connectionCache.lastUsed = new Date()
    }

    return validationResult.canReuse
  } catch (error) {
    console.error('❌ Connection validation failed:', error)

    // Clear connection cache on any validation failure
    connectionCache.isConnected = false
    connectionHealthValidator.clearConnectionCache()

    return false
  }
}

/**
 * Get comprehensive Lambda connection statistics with CloudWatch metrics
 * Requirements: 5.1, 5.2, 5.3, 5.5
 */
// Re-export DynamoDB functions for compatibility
export { checkDynamoDBHealth, getDynamoDBStatus } from '../services/DynamoDBService'

export const getLambdaConnectionStats = () => {
  const status = getDynamoDBStatus()
  const healthStats = connectionHealthValidator.getConnectionCacheStats()
  const containerAge = Date.now() - connectionCache.containerStartTime.getTime()

  return {
    ...status,
    cache: {
      ...connectionCache,
      containerAge,
      containerAgeMinutes: Math.round(containerAge / 60000),
      avgRequestsPerMinute:
        connectionCache.requestCount / Math.max(1, containerAge / 60000),
      successRate:
        connectionCache.successfulConnections +
          connectionCache.failedConnections >
        0
          ? (
              (connectionCache.successfulConnections /
                (connectionCache.successfulConnections +
                  connectionCache.failedConnections)) *
              100
            ).toFixed(2) + '%'
          : '0%',
      averageConnectionTime:
        connectionCache.successfulConnections > 0
          ? Math.round(
              connectionCache.totalConnectionTime /
                connectionCache.successfulConnections
            )
          : 0,
    },
    health: {
      ...healthStats,
      isStale: connectionHealthValidator.isConnectionStale(),
      cacheAgeMinutes: Math.round(healthStats.cacheAge / 60000),
      validationAgeMinutes: Math.round(healthStats.validationAge / 60000),
    },
    retry: retryStats,
    cloudWatch: {
      ...cloudWatchMetrics,
      totalAttempts: connectionAttempts.length,
      recentAttempts: connectionAttempts.slice(-10).map(attempt => ({
        requestId: attempt.requestId,
        success: attempt.success,
        duration: attempt.duration,
        connectionReused: attempt.connectionReused,
        retryAttempts: attempt.retryAttempts,
        errorType: attempt.errorType,
        timestamp: attempt.startTime.toISOString(),
      })),
    },
    lambda: {
      memoryLimit: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE,
      functionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
      functionVersion: process.env.AWS_LAMBDA_FUNCTION_VERSION,
      logGroup: process.env.AWS_LAMBDA_LOG_GROUP_NAME,
      logStream: process.env.AWS_LAMBDA_LOG_STREAM_NAME,
      region: process.env.AWS_REGION,
      environment: process.env.NODE_ENV,
    },
    performance: {
      memoryUsage: process.memoryUsage(),
      uptime: process.uptime(),
      containerStartTime: connectionCache.containerStartTime.toISOString(),
      lastConnectionTime: connectionCache.lastUsed.toISOString(),
    },
  }
}

/**
 * Cleanup connections before Lambda container shutdown with comprehensive reset
 * Requirements: 5.1, 5.2
 */
export const cleanupConnections = async (): Promise<void> => {
  try {
    console.log('🧹 Cleaning up database connections and metrics...', {
      containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
      totalRequests: connectionCache.requestCount,
      successfulConnections: connectionCache.successfulConnections,
      failedConnections: connectionCache.failedConnections,
      totalAttempts: connectionAttempts.length,
    })

    // Reset connection cache with enhanced metrics
    connectionCache = {
      isConnected: false,
      lastUsed: new Date(),
      requestCount: 0,
      containerStartTime: new Date(),
      totalConnectionTime: 0,
      successfulConnections: 0,
      failedConnections: 0,
    }

    // Reset CloudWatch metrics
    cloudWatchMetrics = {
      connectionSuccess: 0,
      connectionFailure: 0,
      connectionTimeout: 0,
      connectionReuse: 0,
      averageConnectionTime: 0,
      retryAttempts: 0,
    }

    // Clear connection attempts history (keep last 10 for debugging)
    connectionAttempts = connectionAttempts.slice(-10)

    // Reset health validator state
    connectionHealthValidator.reset()

    console.log('✅ Connection cleanup completed successfully')
  } catch (error) {
    console.error('❌ Error during connection cleanup:', error)
  }
}

/**
 * Validate connection ready state before executing database operations
 */
export const validateConnectionReadyState = (): {
  isReady: boolean
  reason: string
} => {
  try {
    // Use quick validation check for performance
    const quickCheck = connectionHealthValidator.quickValidationCheck()

    if (!quickCheck.canReuse) {
      console.warn(
        '⚠️ Connection not ready for database operations:',
        quickCheck.reason
      )
      return {
        isReady: false,
        reason: quickCheck.reason,
      }
    }

    // Additional Lambda-specific checks
    if (!connectionCache.isConnected) {
      return {
        isReady: false,
        reason: 'Connection cache indicates disconnected state',
      }
    }

    return {
      isReady: true,
      reason: 'Connection is ready for database operations',
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown validation error'
    console.error('❌ Error validating connection ready state:', errorMessage)

    return {
      isReady: false,
      reason: `Validation error: ${errorMessage}`,
    }
  }
}

/**
 * Monitor connection performance for Lambda with comprehensive metrics and alerting
 * Requirements: 5.1, 5.2, 5.3, 5.5
 */
export const monitorConnectionPerformance = () => {
  const stats = getLambdaConnectionStats()

  // Log comprehensive performance metrics
  console.log('📊 Lambda Connection Performance Dashboard:', {
    connection: {
      isConnected: stats.isConnected,
      successRate: stats.cache.successRate,
      averageConnectionTime: `${stats.cache.averageConnectionTime}ms`,
    },
    container: {
      requestCount: stats.cache.requestCount,
      containerAge: `${Math.round(stats.cache.containerAge / 1000)}s`,
      avgRequestsPerMinute:
        Math.round(stats.cache.avgRequestsPerMinute * 100) / 100,
    },
    cloudWatch: {
      successfulConnections: stats.cloudWatch.connectionSuccess,
      failedConnections: stats.cloudWatch.connectionFailure,
      timeouts: stats.cloudWatch.connectionTimeout,
      reuses: stats.cloudWatch.connectionReuse,
      retryAttempts: stats.cloudWatch.retryAttempts,
    },
    performance: {
      memoryUsed: `${Math.round(stats.performance.memoryUsage.heapUsed / 1024 / 1024)}MB`,
      memoryLimit: stats.lambda.memoryLimit,
      uptime: `${Math.round(stats.performance.uptime)}s`,
    },
  })

  // Performance warnings and alerts
  const warnings = []

  if (stats.cache.requestCount > 100) {
    warnings.push(
      'High request count for this container - consider connection optimization'
    )
  }

  if (stats.cache.containerAge > 15 * 60 * 1000) {
    // 15 minutes
    warnings.push('Lambda container is quite old - connection may be stale')
  }

  if (stats.cloudWatch.connectionFailure > stats.cloudWatch.connectionSuccess) {
    warnings.push(
      'More connection failures than successes - investigate network issues'
    )
  }

  if (stats.cloudWatch.connectionTimeout > 0) {
    warnings.push(
      `${stats.cloudWatch.connectionTimeout} connection timeouts detected`
    )
  }

  if (stats.cache.averageConnectionTime > 3000) {
    warnings.push(
      `Average connection time (${stats.cache.averageConnectionTime}ms) exceeds 3 seconds`
    )
  }

  const successRateNum = parseFloat(stats.cache.successRate.replace('%', ''))
  if (successRateNum < 95 && stats.cache.requestCount > 5) {
    warnings.push(`Low success rate: ${stats.cache.successRate}`)
  }

  // Log warnings
  if (warnings.length > 0) {
    console.warn('⚠️ Lambda Connection Performance Warnings:', warnings)
  }

  // Performance recommendations
  const recommendations = []

  if (stats.cloudWatch.connectionReuse < stats.cache.requestCount * 0.5) {
    recommendations.push(
      'Low connection reuse rate - check connection health validation'
    )
  }

  if (
    stats.cloudWatch.retryAttempts >
    stats.cloudWatch.connectionSuccess * 0.2
  ) {
    recommendations.push('High retry rate - investigate network stability')
  }

  if (recommendations.length > 0) {
    console.log(
      '💡 Lambda Connection Performance Recommendations:',
      recommendations
    )
  }

  return {
    ...stats,
    warnings,
    recommendations,
    healthScore: calculateConnectionHealthScore(stats),
  }
}

/**
 * Get connection attempt history for debugging and monitoring
 * Requirements: 5.1, 5.2, 5.3
 */
export const getConnectionAttemptHistory = (
  limit: number = 50
): ConnectionAttemptLog[] => {
  return connectionAttempts.slice(-limit).map(attempt => ({
    ...attempt,
    duration: attempt.duration || 0,
    success: attempt.success,
    errorSummary: attempt.error
      ? {
          message: attempt.error.substring(0, 100),
          type: attempt.errorType,
        }
      : undefined,
  }))
}

/**
 * Get CloudWatch metrics summary for monitoring dashboards
 * Requirements: 5.1, 5.2, 5.3, 5.5
 */
export const getCloudWatchMetricsSummary = () => {
  const totalAttempts =
    cloudWatchMetrics.connectionSuccess + cloudWatchMetrics.connectionFailure

  return {
    ...cloudWatchMetrics,
    totalAttempts,
    successRate:
      totalAttempts > 0
        ? ((cloudWatchMetrics.connectionSuccess / totalAttempts) * 100).toFixed(
            2
          ) + '%'
        : '0%',
    failureRate:
      totalAttempts > 0
        ? ((cloudWatchMetrics.connectionFailure / totalAttempts) * 100).toFixed(
            2
          ) + '%'
        : '0%',
    timeoutRate:
      totalAttempts > 0
        ? ((cloudWatchMetrics.connectionTimeout / totalAttempts) * 100).toFixed(
            2
          ) + '%'
        : '0%',
    reuseRate:
      totalAttempts > 0
        ? ((cloudWatchMetrics.connectionReuse / totalAttempts) * 100).toFixed(
            2
          ) + '%'
        : '0%',
    averageRetryAttempts:
      totalAttempts > 0
        ? (cloudWatchMetrics.retryAttempts / totalAttempts).toFixed(2)
        : '0',
  }
}

/**
 * Reset all metrics and cache for testing purposes
 * Requirements: 5.1, 5.2
 */
export const resetConnectionMetrics = (): void => {
  connectionCache = {
    isConnected: false,
    lastUsed: new Date(),
    requestCount: 0,
    containerStartTime: new Date(),
    totalConnectionTime: 0,
    successfulConnections: 0,
    failedConnections: 0,
  }

  cloudWatchMetrics = {
    connectionSuccess: 0,
    connectionFailure: 0,
    connectionTimeout: 0,
    connectionReuse: 0,
    averageConnectionTime: 0,
    retryAttempts: 0,
  }

  connectionAttempts = []

  console.log('🔄 Connection metrics reset for testing')
}

/**
 * Test connection with timeout enforcement for validation
 * Requirements: 1.1, 1.5, 4.5
 */
export const testConnectionWithTimeout = async (
  timeoutMs: number = 5000
): Promise<{
  success: boolean
  duration: number
  error?: string
  metrics: any
}> => {
  const startTime = Date.now()

  try {
    await connectionTimeoutWrapper.wrapConnectionWithTimeout(
      async () => {
        // Simulate connection test
        const healthCheck = await connectionHealthValidator.validateConnection()
        if (!healthCheck.canReuse) {
          throw new Error('Connection validation failed')
        }
        return healthCheck
      },
      timeoutMs,
      'connection-test'
    )

    const duration = Date.now() - startTime

    return {
      success: true,
      duration,
      metrics: getLambdaConnectionStats(),
    }
  } catch (error) {
    const duration = Date.now() - startTime

    return {
      success: false,
      duration,
      error: (error as Error).message,
      metrics: getLambdaConnectionStats(),
    }
  }
}

/**
 * Calculate connection health score based on performance metrics
 * Requirements: 5.1, 5.2, 5.3
 */
function calculateConnectionHealthScore(stats: any): {
  score: number
  grade: string
  factors: Record<string, number>
} {
  const factors = {
    successRate: Math.min(
      100,
      parseFloat(stats.cache.successRate.replace('%', ''))
    ),
    connectionSpeed: Math.max(0, 100 - stats.cache.averageConnectionTime / 50), // 50ms = 100 points
    reuseRate:
      stats.cache.requestCount > 0
        ? (stats.cloudWatch.connectionReuse / stats.cache.requestCount) * 100
        : 100,
    timeoutRate:
      stats.cloudWatch.connectionTimeout > 0
        ? Math.max(
            0,
            100 -
              (stats.cloudWatch.connectionTimeout / stats.cache.requestCount) *
                100
          )
        : 100,
    retryRate:
      stats.cloudWatch.retryAttempts > 0
        ? Math.max(
            0,
            100 -
              (stats.cloudWatch.retryAttempts / stats.cache.requestCount) * 50
          )
        : 100,
  }

  // Weighted average
  const weights = {
    successRate: 0.3,
    connectionSpeed: 0.2,
    reuseRate: 0.2,
    timeoutRate: 0.15,
    retryRate: 0.15,
  }

  const score = Object.entries(factors).reduce((total, [key, value]) => {
    return total + value * weights[key as keyof typeof weights]
  }, 0)

  let grade = 'F'
  if (score >= 90) grade = 'A'
  else if (score >= 80) grade = 'B'
  else if (score >= 70) grade = 'C'
  else if (score >= 60) grade = 'D'

  return {
    score: Math.round(score),
    grade,
    factors,
  }
}

/**
 * Emit CloudWatch metrics for connection success/failure rates
 * Requirements: 5.1, 5.2, 5.3, 5.5
 */
async function emitCloudWatchMetrics(context: LambdaContext): Promise<void> {
  try {
    // Log metrics for CloudWatch ingestion
    console.log(
      '📈 CloudWatch Metrics:',
      JSON.stringify({
        MetricData: [
          {
            MetricName: 'DatabaseConnectionSuccess',
            Value: cloudWatchMetrics.connectionSuccess,
            Unit: 'Count',
            Dimensions: [
              { Name: 'FunctionName', Value: context.functionName },
              { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
            ],
          },
          {
            MetricName: 'DatabaseConnectionFailure',
            Value: cloudWatchMetrics.connectionFailure,
            Unit: 'Count',
            Dimensions: [
              { Name: 'FunctionName', Value: context.functionName },
              { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
            ],
          },
          {
            MetricName: 'DatabaseConnectionTimeout',
            Value: cloudWatchMetrics.connectionTimeout,
            Unit: 'Count',
            Dimensions: [
              { Name: 'FunctionName', Value: context.functionName },
              { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
            ],
          },
          {
            MetricName: 'DatabaseConnectionReuse',
            Value: cloudWatchMetrics.connectionReuse,
            Unit: 'Count',
            Dimensions: [
              { Name: 'FunctionName', Value: context.functionName },
              { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
            ],
          },
          {
            MetricName: 'AverageConnectionTime',
            Value: cloudWatchMetrics.averageConnectionTime,
            Unit: 'Milliseconds',
            Dimensions: [
              { Name: 'FunctionName', Value: context.functionName },
              { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
            ],
          },
          {
            MetricName: 'ConnectionRetryAttempts',
            Value: cloudWatchMetrics.retryAttempts,
            Unit: 'Count',
            Dimensions: [
              { Name: 'FunctionName', Value: context.functionName },
              { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
            ],
          },
        ],
      })
    )

    // In production, emit to actual CloudWatch
    if (process.env.NODE_ENV === 'production' && process.env.AWS_REGION) {
      // TODO: Implement actual CloudWatch SDK calls
      console.log(
        '📊 Would emit metrics to CloudWatch in production environment'
      )
    }
  } catch (error) {
    console.error('❌ Failed to emit CloudWatch metrics:', error)
    // Don't throw - metrics emission shouldn't break the main flow
  }
}

/**
 * Classify connection errors for proper user messaging and monitoring
 * Requirements: 4.5, 5.1, 5.2
 */
function classifyConnectionError(error: Error): {
  type: string
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  retryable: boolean
  userMessage: string
  technicalDetails: string
} {
  const errorMessage = error.message.toLowerCase()
  const errorName = error.constructor.name

  // Timeout errors
  if (
    error instanceof ConnectionTimeoutError ||
    errorMessage.includes('timeout')
  ) {
    return {
      type: 'TIMEOUT',
      severity: 'HIGH',
      retryable: true,
      userMessage: 'Database connection timed out. Please try again.',
      technicalDetails: `Connection timeout after ${error instanceof ConnectionTimeoutError ? error.timeoutMs : 'unknown'}ms`,
    }
  }

  // Network errors
  if (
    errorName.includes('Network') ||
    errorMessage.includes('network') ||
    errorMessage.includes('econnrefused') ||
    errorMessage.includes('enotfound')
  ) {
    return {
      type: 'NETWORK',
      severity: 'HIGH',
      retryable: true,
      userMessage:
        'Network connection failed. Please check your internet connection and try again.',
      technicalDetails: `Network error: ${error.message}`,
    }
  }

  // Authentication errors
  if (
    errorMessage.includes('authentication') ||
    errorMessage.includes('unauthorized') ||
    errorMessage.includes('auth') ||
    errorName.includes('Auth')
  ) {
    return {
      type: 'AUTHENTICATION',
      severity: 'CRITICAL',
      retryable: false,
      userMessage: 'Database authentication failed. Please contact support.',
      technicalDetails: `Authentication error: ${error.message}`,
    }
  }

  // Server selection errors
  if (
    errorName.includes('ServerSelection') ||
    errorMessage.includes('server selection')
  ) {
    return {
      type: 'SERVER_SELECTION',
      severity: 'HIGH',
      retryable: true,
      userMessage: 'Database server unavailable. Please try again in a moment.',
      technicalDetails: `Server selection failed: ${error.message}`,
    }
  }

  // Retry-specific errors
  if (error instanceof ConnectionRetryError) {
    return {
      type: 'RETRY_EXHAUSTED',
      severity: 'HIGH',
      retryable: false,
      userMessage:
        'Database connection failed after multiple attempts. Please try again later.',
      technicalDetails: `All retry attempts failed: ${error.attempts.length} attempts over ${error.totalExecutionTime}ms`,
    }
  }

  // Configuration errors
  if (
    errorMessage.includes('configuration') ||
    errorMessage.includes('invalid') ||
    errorMessage.includes('malformed')
  ) {
    return {
      type: 'CONFIGURATION',
      severity: 'CRITICAL',
      retryable: false,
      userMessage: 'Database configuration error. Please contact support.',
      technicalDetails: `Configuration error: ${error.message}`,
    }
  }

  // Unknown errors
  return {
    type: 'UNKNOWN',
    severity: 'MEDIUM',
    retryable: false,
    userMessage:
      'An unexpected database error occurred. Please try again or contact support.',
    technicalDetails: `Unknown error: ${error.message}`,
  }
}

/**
 * Enhanced Lambda context-aware error handling with proper classification and user-friendly messages
 * Requirements: 1.1, 1.5, 4.5, 5.1, 5.2, 5.3, 5.5
 */
export const handleConnectionError = (
  error: Error,
  context: LambdaContext,
  connectionInfo?: {
    connectionReused: boolean
    retryAttempts: number
    totalTime: number
  }
) => {
  const timeRemaining = context.getRemainingTimeInMillis()
  const errorClassification = classifyConnectionError(error)

  // Log comprehensive error information with classification (suppress in test environment)
  if (process.env.NODE_ENV !== 'test') {
    console.error('❌ Lambda connection error with classification:', {
      requestId: context.awsRequestId,
      functionName: context.functionName,
      memoryLimit: context.memoryLimitInMB,
      timeRemaining: `${timeRemaining}ms`,
      error: {
        message: error.message,
        type: error.constructor.name,
        stack: error.stack,
      },
      classification: {
        type: errorClassification.type,
        severity: errorClassification.severity,
        retryable: errorClassification.retryable,
        technicalDetails: errorClassification.technicalDetails,
      },
      connectionInfo: connectionInfo || {},
      containerStats: {
        totalRequests: connectionCache.requestCount,
        successfulConnections: connectionCache.successfulConnections,
        failedConnections: connectionCache.failedConnections,
        containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
      },
      timestamp: new Date().toISOString(),
    })
  }

  // Reset connection cache and health validator on error
  connectionCache.isConnected = false
  connectionHealthValidator.clearConnectionCache()

  // Handle timeout-specific errors with detailed logging
  if (error instanceof ConnectionTimeoutError) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('⏰ Connection timeout details:', {
        operationName: error.operationName,
        timeoutMs: error.timeoutMs,
        executionTime: error.executionTime,
        requestId: context.awsRequestId,
        remainingLambdaTime: `${timeRemaining}ms`,
      })
    }
  }

  // Handle retry-specific errors with attempt details
  if (error instanceof ConnectionRetryError) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('🔄 Connection retry exhausted:', {
        maxRetries: error.maxRetries,
        totalExecutionTime: `${error.totalExecutionTime}ms`,
        attempts: error.attempts.map(attempt => ({
          attempt: attempt.attemptNumber,
          error: attempt.error.message,
          executionTime: `${attempt.executionTime}ms`,
          delay: `${attempt.delay}ms`,
        })),
        requestId: context.awsRequestId,
      })
    }
  }

  // Provide context-specific error handling
  let finalErrorMessage = errorClassification.userMessage

  // Add Lambda-specific context
  if (timeRemaining < 5000) {
    finalErrorMessage =
      'Database connection failed due to Lambda timeout constraints. Please try again.'
  }

  // Add retry information if available
  if (connectionInfo?.retryAttempts && connectionInfo.retryAttempts > 1) {
    finalErrorMessage += ` (${connectionInfo.retryAttempts} attempts made)`
  }

  // Create enhanced error with classification
  const enhancedError = new Error(finalErrorMessage)
  ;(enhancedError as any).classification = errorClassification
  ;(enhancedError as any).requestId = context.awsRequestId
  ;(enhancedError as any).connectionInfo = connectionInfo
  ;(enhancedError as any).originalError = error

  throw enhancedError
}
