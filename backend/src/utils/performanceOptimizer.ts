/**
 * Performance optimization utilities for AWS Lambda
 * Helps reduce cold start times and improve overall performance
 * Includes CloudWatch metrics integration for monitoring
 */

import {
    CloudWatchClient,
    MetricDatum,
    PutMetricDataCommand,
    StandardUnit,
} from '@aws-sdk/client-cloudwatch'
import { performance } from 'perf_hooks'
import { costMonitor } from './costMonitor'
import { logError, logger, logInfo } from './logger'

interface PerformanceMetrics {
  coldStart: boolean
  initTime: number
  dbConnectionTime?: number
  requestProcessingTime?: number
  totalTime: number
  memoryUsed?: number
  errorCount?: number
  statusCode?: number
}

interface CloudWatchMetrics {
  namespace: string
  dimensions: { [key: string]: string }
  enabled: boolean
}

class PerformanceOptimizer {
  private static instance: PerformanceOptimizer
  private isColdStart: boolean = true
  private initStartTime: number
  private metrics: PerformanceMetrics[] = []
  private cloudWatchClient: CloudWatchClient | null = null
  private cloudWatchConfig: CloudWatchMetrics

  private constructor() {
    this.initStartTime = performance.now()

    // Initialize CloudWatch configuration
    this.cloudWatchConfig = {
      namespace: 'SrujanaOnline/Lambda',
      dimensions: {
        Environment: process.env.NODE_ENV || 'development',
        FunctionName: process.env.AWS_LAMBDA_FUNCTION_NAME || 'local',
        Version: process.env.AWS_LAMBDA_FUNCTION_VERSION || '$LATEST',
      },
      enabled:
        process.env.NODE_ENV === 'production' &&
        !!process.env.AWS_LAMBDA_FUNCTION_NAME,
    }

    // Initialize CloudWatch client if enabled
    if (this.cloudWatchConfig.enabled) {
      this.cloudWatchClient = new CloudWatchClient({
        region: process.env.AWS_REGION || 'ap-south-1',
      })
    }

    // Warm up critical modules during cold start
    this.warmUpModules()
  }

  public static getInstance(): PerformanceOptimizer {
    if (!PerformanceOptimizer.instance) {
      PerformanceOptimizer.instance = new PerformanceOptimizer()
    }
    return PerformanceOptimizer.instance
  }

  /**
   * Pre-load and warm up critical modules to reduce cold start impact
   */
  private warmUpModules(): void {
    try {
      // Pre-load commonly used modules
      require('jsonwebtoken')
      require('bcryptjs')
      require('@aws-sdk/client-dynamodb')
      require('@aws-sdk/client-s3')

      // Pre-compile commonly used regex patterns
      this.preCompileRegexPatterns()

      // Initialize connection pools
      this.initializeConnectionPools()
    } catch (error) {
      console.warn('Module warm-up failed:', error)
    }
  }

  /**
   * Pre-compile regex patterns used in validation
   */
  private preCompileRegexPatterns(): void {
    // Pre-compile regex patterns for better performance
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{6,}$/
    const fileNameRegex = /[^a-zA-Z0-9\s-]/g

    // Test patterns to ensure they're compiled
    emailRegex.test('test@example.com')
    passwordRegex.test('Test123')
    fileNameRegex.test('test-file-name')
  }

  /**
   * Initialize connection pools and caches
   */
  private async initializeConnectionPools(): Promise<void> {
    // Pre-initialize HTTP agents for better connection reuse
    const https = await import('https')
    const http = await import('http')

    // Create keep-alive agents
    const httpsAgent = new https.Agent({
      keepAlive: true,
      maxSockets: 5,
      maxFreeSockets: 2,
      timeout: 30000,
    })

    const httpAgent = new http.Agent({
      keepAlive: true,
      maxSockets: 5,
      maxFreeSockets: 2,
      timeout: 30000,
    })

    // Store agents for reuse
    ;(global as any).httpsAgent = httpsAgent
    ;(global as any).httpAgent = httpAgent
  }

  /**
   * Mark the end of cold start initialization
   */
  public markColdStartEnd(): void {
    if (this.isColdStart) {
      const initTime = performance.now() - this.initStartTime
      logger.logColdStart(initTime, {
        memoryLimit: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE,
        runtime: process.version,
      })
      this.isColdStart = false
    }
  }

  /**
   * Start tracking a request
   */
  public startRequest(): { requestId: string; startTime: number } {
    const requestId = Math.random().toString(36).substring(7)
    const startTime = performance.now()

    return { requestId, startTime }
  }

  /**
   * Record performance metrics for a request
   */
  public recordMetrics(
    requestId: string,
    startTime: number,
    dbConnectionTime?: number,
    statusCode?: number,
    errorCount?: number
  ): PerformanceMetrics {
    const totalTime = performance.now() - startTime
    const initTime = this.isColdStart
      ? performance.now() - this.initStartTime
      : 0
    const memoryUsed = process.memoryUsage().heapUsed / 1024 / 1024 // MB

    const metrics: PerformanceMetrics = {
      coldStart: this.isColdStart,
      initTime,
      dbConnectionTime,
      requestProcessingTime: totalTime - (dbConnectionTime || 0),
      totalTime,
      memoryUsed,
      statusCode,
      errorCount: errorCount || 0,
    }

    // Store metrics (keep only last 10 for memory efficiency)
    this.metrics.push(metrics)
    if (this.metrics.length > 10) {
      this.metrics.shift()
    }

    // Send metrics to CloudWatch
    this.sendMetricsToCloudWatch(metrics).catch(error => {
      console.warn('Failed to send metrics to CloudWatch:', error)
    })

    // Log performance metrics
    logInfo(`Request ${requestId} performance metrics`, {
      requestId,
      coldStart: metrics.coldStart,
      totalTime: metrics.totalTime,
      dbConnectionTime: metrics.dbConnectionTime,
      processingTime: metrics.requestProcessingTime,
      memoryUsed: metrics.memoryUsed,
      statusCode: metrics.statusCode,
      errorCount: metrics.errorCount,
    })

    // Track cost metrics
    if (metrics.memoryUsed && metrics.totalTime) {
      costMonitor
        .trackLambdaInvocation(metrics.totalTime, metrics.memoryUsed)
        .catch(error => {
          logError('Failed to track Lambda cost', error)
        })
    }

    return metrics
  }

  /**
   * Send performance metrics to CloudWatch
   */
  private async sendMetricsToCloudWatch(
    metrics: PerformanceMetrics
  ): Promise<void> {
    if (!this.cloudWatchClient || !this.cloudWatchConfig.enabled) {
      return
    }

    const metricData: MetricDatum[] = [
      {
        MetricName: 'Duration',
        Value: metrics.totalTime,
        Unit: StandardUnit.Milliseconds,
        Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(
          ([Name, Value]) => ({
            Name,
            Value,
          })
        ),
        Timestamp: new Date(),
      },
      {
        MetricName: 'ColdStart',
        Value: metrics.coldStart ? 1 : 0,
        Unit: StandardUnit.Count,
        Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(
          ([Name, Value]) => ({
            Name,
            Value,
          })
        ),
        Timestamp: new Date(),
      },
      {
        MetricName: 'MemoryUtilization',
        Value: metrics.memoryUsed || 0,
        Unit: StandardUnit.Bytes,
        Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(
          ([Name, Value]) => ({
            Name,
            Value,
          })
        ),
        Timestamp: new Date(),
      },
    ]

    try {
      // Add database connection time if available
      if (metrics.dbConnectionTime) {
        metricData.push({
          MetricName: 'DatabaseConnectionTime',
          Value: metrics.dbConnectionTime,
          Unit: StandardUnit.Milliseconds,
          Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(
            ([Name, Value]) => ({
              Name,
              Value,
            })
          ),
          Timestamp: new Date(),
        })
      }

      // Add error count if available
      if (metrics.errorCount !== undefined) {
        metricData.push({
          MetricName: 'Errors',
          Value: metrics.errorCount,
          Unit: StandardUnit.Count,
          Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(
            ([Name, Value]) => ({
              Name,
              Value,
            })
          ),
          Timestamp: new Date(),
        })
      }

      // Add status code metrics
      if (metrics.statusCode) {
        metricData.push({
          MetricName: 'HTTPStatusCode',
          Value: metrics.statusCode,
          Unit: StandardUnit.None,
          Dimensions: [
            ...Object.entries(this.cloudWatchConfig.dimensions).map(
              ([Name, Value]) => ({
                Name,
                Value,
              })
            ),
            {
              Name: 'StatusCode',
              Value: metrics.statusCode.toString(),
            },
          ],
          Timestamp: new Date(),
        })
      }

      const command = new PutMetricDataCommand({
        Namespace: this.cloudWatchConfig.namespace,
        MetricData: metricData,
      })

      await this.cloudWatchClient.send(command)
    } catch (error) {
      logError('Error sending metrics to CloudWatch', error as Error, {
        namespace: this.cloudWatchConfig.namespace,
        metricsCount: metricData.length,
      })
    }
  }

  /**
   * Get average performance metrics
   */
  public getAverageMetrics(): Partial<PerformanceMetrics> {
    if (this.metrics.length === 0) {
      return {}
    }

    const totals = this.metrics.reduce(
      (acc, metric) => ({
        totalTime: acc.totalTime + metric.totalTime,
        dbConnectionTime: acc.dbConnectionTime + (metric.dbConnectionTime || 0),
        requestProcessingTime:
          acc.requestProcessingTime + (metric.requestProcessingTime || 0),
        coldStarts: acc.coldStarts + (metric.coldStart ? 1 : 0),
      }),
      {
        totalTime: 0,
        dbConnectionTime: 0,
        requestProcessingTime: 0,
        coldStarts: 0,
      }
    )

    const count = this.metrics.length

    return {
      totalTime: totals.totalTime / count,
      dbConnectionTime: totals.dbConnectionTime / count,
      requestProcessingTime: totals.requestProcessingTime / count,
      coldStart: totals.coldStarts > 0,
    }
  }

  /**
   * Optimize memory usage by cleaning up unused resources
   */
  public optimizeMemory(): void {
    // Force garbage collection if available
    if (global.gc) {
      global.gc()
    }

    // Clear old metrics
    if (this.metrics.length > 5) {
      this.metrics = this.metrics.slice(-5)
    }
  }

  /**
   * Send custom metric to CloudWatch
   */
  public async sendCustomMetric(
    metricName: string,
    value: number,
    unit: StandardUnit = StandardUnit.Count,
    dimensions?: { [key: string]: string }
  ): Promise<void> {
    if (!this.cloudWatchClient || !this.cloudWatchConfig.enabled) {
      return
    }

    try {
      const metricDimensions = {
        ...this.cloudWatchConfig.dimensions,
        ...dimensions,
      }

      const command = new PutMetricDataCommand({
        Namespace: this.cloudWatchConfig.namespace,
        MetricData: [
          {
            MetricName: metricName,
            Value: value,
            Unit: unit,
            Dimensions: Object.entries(metricDimensions).map(
              ([Name, Value]) => ({
                Name,
                Value,
              })
            ),
            Timestamp: new Date(),
          },
        ],
      })

      await this.cloudWatchClient.send(command)
    } catch (error) {
      logError(`Error sending custom metric ${metricName}`, error as Error, {
        metricName,
        value,
        unit,
        dimensions,
      })
    }
  }

  /**
   * Track API endpoint performance
   */
  public async trackEndpointPerformance(
    endpoint: string,
    method: string,
    duration: number,
    statusCode: number
  ): Promise<void> {
    await this.sendCustomMetric(
      'EndpointDuration',
      duration,
      StandardUnit.Milliseconds,
      {
        Endpoint: endpoint,
        Method: method,
        StatusCode: statusCode.toString(),
      }
    )

    // Track success/error rates
    const isError = statusCode >= 400
    await this.sendCustomMetric('EndpointRequests', 1, StandardUnit.Count, {
      Endpoint: endpoint,
      Method: method,
      Status: isError ? 'Error' : 'Success',
    })
  }

  /**
   * Track database operation performance
   */
  public async trackDatabaseOperation(
    operation: string,
    duration: number,
    success: boolean
  ): Promise<void> {
    await this.sendCustomMetric(
      'DatabaseOperationDuration',
      duration,
      StandardUnit.Milliseconds,
      {
        Operation: operation,
        Status: success ? 'Success' : 'Error',
      }
    )

    await this.sendCustomMetric('DatabaseOperations', 1, StandardUnit.Count, {
      Operation: operation,
      Status: success ? 'Success' : 'Error',
    })
  }

  /**
   * Get performance recommendations based on metrics
   */
  public getPerformanceRecommendations(): string[] {
    const recommendations: string[] = []
    const avgMetrics = this.getAverageMetrics()

    if (avgMetrics.totalTime && avgMetrics.totalTime > 5000) {
      recommendations.push(
        'Consider increasing Lambda memory allocation for better performance'
      )
    }

    if (avgMetrics.dbConnectionTime && avgMetrics.dbConnectionTime > 2000) {
      recommendations.push(
        'Database connection time is high - consider connection pooling optimization'
      )
    }

    if (
      this.metrics.filter(m => m.coldStart).length >
      this.metrics.length * 0.3
    ) {
      recommendations.push(
        'High cold start rate - consider provisioned concurrency for production'
      )
    }

    const avgMemory =
      this.metrics.reduce((sum, m) => sum + (m.memoryUsed || 0), 0) /
      this.metrics.length
    if (avgMemory > 400) {
      // Assuming 512MB limit
      recommendations.push(
        'High memory usage detected - consider optimizing memory allocation'
      )
    }

    const errorRate =
      this.metrics.filter(m => (m.errorCount || 0) > 0).length /
      this.metrics.length
    if (errorRate > 0.05) {
      // 5% error rate
      recommendations.push(
        'High error rate detected - investigate error patterns'
      )
    }

    return recommendations
  }

  /**
   * Get current performance status
   */
  public getPerformanceStatus(): {
    status: 'healthy' | 'warning' | 'critical'
    metrics: Partial<PerformanceMetrics>
    recommendations: string[]
  } {
    const avgMetrics = this.getAverageMetrics()
    const recommendations = this.getPerformanceRecommendations()

    let status: 'healthy' | 'warning' | 'critical' = 'healthy'

    if (recommendations.length > 2) {
      status = 'critical'
    } else if (recommendations.length > 0) {
      status = 'warning'
    }

    return {
      status,
      metrics: avgMetrics,
      recommendations,
    }
  }
}

// Export singleton instance
export const performanceOptimizer = PerformanceOptimizer.getInstance()

/**
 * Middleware to track request performance
 */
export const withPerformanceTracking = (handler: Function) => {
  return async (event: any, context: any, callback?: Function) => {
    const { requestId, startTime } = performanceOptimizer.startRequest()
    let dbConnectionTime: number | undefined

    try {
      // Mark cold start end if this is the first request
      performanceOptimizer.markColdStartEnd()

      // Track database connection time
      const dbStartTime = performance.now()
      const result = await handler(event, context, callback)
      dbConnectionTime = performance.now() - dbStartTime

      // Record metrics
      performanceOptimizer.recordMetrics(requestId, startTime, dbConnectionTime)

      // Optimize memory periodically
      if (Math.random() < 0.1) {
        // 10% chance
        performanceOptimizer.optimizeMemory()
      }

      return result
    } catch (error) {
      // Record metrics even for failed requests
      performanceOptimizer.recordMetrics(requestId, startTime, dbConnectionTime)
      throw error
    }
  }
}

/**
 * Express middleware for performance tracking
 */
export const performanceMiddleware = (req: any, res: any, next: any) => {
  const { requestId, startTime } = performanceOptimizer.startRequest()

  // Add performance data to request
  req.performance = {
    requestId,
    startTime,
  }

  // Track response time and log request
  res.on('finish', () => {
    const duration = performance.now() - startTime
    performanceOptimizer.recordMetrics(
      requestId,
      startTime,
      undefined,
      res.statusCode
    )

    // Log request with structured logging
    logger.logRequest(
      req.method,
      req.originalUrl,
      res.statusCode,
      duration,
      requestId,
      req.user?.id,
      {
        userAgent: req.get('User-Agent'),
        ip: req.ip,
        contentLength: res.get('Content-Length'),
        referrer: req.get('Referrer'),
      }
    )
  })

  next()
}

export default performanceOptimizer
