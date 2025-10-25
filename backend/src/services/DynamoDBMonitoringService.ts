import { CloudWatchClient, Dimension, MetricDatum, PutMetricDataCommand } from '@aws-sdk/client-cloudwatch'
import config from '../config'

export interface OperationMetrics {
  operation: string
  tableName: string
  indexName?: string
  executionTime: number
  itemCount: number
  consumedCapacity?: number
  success: boolean
  errorType?: string
  timestamp: number
}

export interface UserActivityMetrics {
  userId?: string
  operation: string
  endpoint: string
  userAgent?: string
  ipAddress?: string
  timestamp: number
  success: boolean
  responseTime: number
}

export interface SystemHealthMetrics {
  cpuUsage?: number
  memoryUsage?: number
  activeConnections: number
  errorRate: number
  averageResponseTime: number
  timestamp: number
}

export interface AlertThresholds {
  errorRateThreshold: number // Percentage
  responseTimeThreshold: number // Milliseconds
  capacityUtilizationThreshold: number // Percentage
  freeTierUsageThreshold: number // Percentage
}

/**
 * DynamoDB Monitoring and Analytics Service
 * 
 * Provides comprehensive monitoring for DynamoDB operations including:
 * - Performance metrics tracking
 * - Error rate monitoring
 * - Capacity utilization tracking
 * - User activity analytics
 * - CloudWatch integration
 * - Real-time alerting
 */
export class DynamoDBMonitoringService {
  private cloudWatchClient: CloudWatchClient
  private metricsBuffer: MetricDatum[] = []
  private operationMetrics: OperationMetrics[] = []
  private userActivityMetrics: UserActivityMetrics[] = []
  private systemHealthMetrics: SystemHealthMetrics[] = []
  
  // Configuration
  private readonly METRICS_NAMESPACE = 'SrujanaOnline/DynamoDB'
  private readonly BUFFER_SIZE = 20 // CloudWatch batch limit
  private readonly FLUSH_INTERVAL = 30000 // 30 seconds
  private readonly METRICS_RETENTION = 24 * 60 * 60 * 1000 // 24 hours
  
  // Alert thresholds
  private alertThresholds: AlertThresholds = {
    errorRateThreshold: 5, // 5%
    responseTimeThreshold: 3000, // 3 seconds
    capacityUtilizationThreshold: 80, // 80%
    freeTierUsageThreshold: 85 // 85%
  }
  
  // Free tier tracking
  private freeTierUsage = {
    readCapacityUnits: 0,
    writeCapacityUnits: 0,
    storageBytes: 0,
    lastReset: Date.now(),
    monthlyLimits: {
      readCapacityUnits: 25 * 60 * 60 * 24 * 30, // 25 RCU * seconds in a month
      writeCapacityUnits: 25 * 60 * 60 * 24 * 30, // 25 WCU * seconds in a month
      storageBytes: 25 * 1024 * 1024 * 1024 // 25 GB
    }
  }

  constructor() {
    this.cloudWatchClient = new CloudWatchClient({
      region: config.AWS_REGION || 'us-east-1',
      ...(config.AWS_ACCESS_KEY_ID && {
        credentials: {
          accessKeyId: config.AWS_ACCESS_KEY_ID,
          secretAccessKey: config.AWS_SECRET_ACCESS_KEY
        }
      })
    })

    // Start periodic metrics flushing
    this.startMetricsFlushTimer()
    
    // Start periodic cleanup
    this.startCleanupTimer()
  }

  /**
   * Track DynamoDB operation metrics
   */
  trackOperation(metrics: OperationMetrics): void {
    // Store in local buffer
    this.operationMetrics.push(metrics)
    
    // Create CloudWatch metrics
    const dimensions: Dimension[] = [
      { Name: 'Operation', Value: metrics.operation },
      { Name: 'TableName', Value: metrics.tableName }
    ]
    
    if (metrics.indexName) {
      dimensions.push({ Name: 'IndexName', Value: metrics.indexName })
    }

    // Execution time metric
    this.addMetric({
      MetricName: 'ExecutionTime',
      Value: metrics.executionTime,
      Unit: 'Milliseconds',
      Dimensions: dimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // Item count metric
    this.addMetric({
      MetricName: 'ItemCount',
      Value: metrics.itemCount,
      Unit: 'Count',
      Dimensions: dimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // Consumed capacity metric
    if (metrics.consumedCapacity) {
      this.addMetric({
        MetricName: 'ConsumedCapacity',
        Value: metrics.consumedCapacity,
        Unit: 'Count',
        Dimensions: dimensions,
        Timestamp: new Date(metrics.timestamp)
      })
      
      // Update free tier usage
      this.updateFreeTierUsage(metrics.consumedCapacity, 0)
    }

    // Success/error metrics
    this.addMetric({
      MetricName: metrics.success ? 'SuccessCount' : 'ErrorCount',
      Value: 1,
      Unit: 'Count',
      Dimensions: dimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // Error type metric
    if (!metrics.success && metrics.errorType) {
      this.addMetric({
        MetricName: 'ErrorsByType',
        Value: 1,
        Unit: 'Count',
        Dimensions: [
          ...dimensions,
          { Name: 'ErrorType', Value: metrics.errorType }
        ],
        Timestamp: new Date(metrics.timestamp)
      })
    }

    // Check for alerts
    this.checkOperationAlerts(metrics)
  }

  /**
   * Track user activity metrics
   */
  trackUserActivity(metrics: UserActivityMetrics): void {
    this.userActivityMetrics.push(metrics)
    
    const dimensions: Dimension[] = [
      { Name: 'Operation', Value: metrics.operation },
      { Name: 'Endpoint', Value: metrics.endpoint }
    ]

    // Response time metric
    this.addMetric({
      MetricName: 'UserResponseTime',
      Value: metrics.responseTime,
      Unit: 'Milliseconds',
      Dimensions: dimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // User activity count
    this.addMetric({
      MetricName: 'UserActivity',
      Value: 1,
      Unit: 'Count',
      Dimensions: dimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // Success/error for user operations
    this.addMetric({
      MetricName: metrics.success ? 'UserSuccessCount' : 'UserErrorCount',
      Value: 1,
      Unit: 'Count',
      Dimensions: dimensions,
      Timestamp: new Date(metrics.timestamp)
    })
  }

  /**
   * Track system health metrics
   */
  trackSystemHealth(metrics: SystemHealthMetrics): void {
    this.systemHealthMetrics.push(metrics)
    
    const baseDimensions: Dimension[] = [
      { Name: 'Service', Value: 'SrujanaOnline' }
    ]

    // CPU usage
    if (metrics.cpuUsage !== undefined) {
      this.addMetric({
        MetricName: 'CPUUsage',
        Value: metrics.cpuUsage,
        Unit: 'Percent',
        Dimensions: baseDimensions,
        Timestamp: new Date(metrics.timestamp)
      })
    }

    // Memory usage
    if (metrics.memoryUsage !== undefined) {
      this.addMetric({
        MetricName: 'MemoryUsage',
        Value: metrics.memoryUsage,
        Unit: 'Percent',
        Dimensions: baseDimensions,
        Timestamp: new Date(metrics.timestamp)
      })
    }

    // Active connections
    this.addMetric({
      MetricName: 'ActiveConnections',
      Value: metrics.activeConnections,
      Unit: 'Count',
      Dimensions: baseDimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // Error rate
    this.addMetric({
      MetricName: 'ErrorRate',
      Value: metrics.errorRate,
      Unit: 'Percent',
      Dimensions: baseDimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // Average response time
    this.addMetric({
      MetricName: 'AverageResponseTime',
      Value: metrics.averageResponseTime,
      Unit: 'Milliseconds',
      Dimensions: baseDimensions,
      Timestamp: new Date(metrics.timestamp)
    })

    // Check system health alerts
    this.checkSystemHealthAlerts(metrics)
  }

  /**
   * Track free tier usage
   */
  trackFreeTierUsage(readCapacity: number = 0, writeCapacity: number = 0, storageBytes: number = 0): void {
    this.updateFreeTierUsage(readCapacity, writeCapacity, storageBytes)
    
    const dimensions: Dimension[] = [
      { Name: 'Service', Value: 'SrujanaOnline' },
      { Name: 'Tier', Value: 'Free' }
    ]

    // Read capacity usage percentage
    const readUsagePercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimits.readCapacityUnits) * 100
    this.addMetric({
      MetricName: 'FreeTierReadUsage',
      Value: readUsagePercent,
      Unit: 'Percent',
      Dimensions: dimensions,
      Timestamp: new Date()
    })

    // Write capacity usage percentage
    const writeUsagePercent = (this.freeTierUsage.writeCapacityUnits / this.freeTierUsage.monthlyLimits.writeCapacityUnits) * 100
    this.addMetric({
      MetricName: 'FreeTierWriteUsage',
      Value: writeUsagePercent,
      Unit: 'Percent',
      Dimensions: dimensions,
      Timestamp: new Date()
    })

    // Storage usage percentage
    const storageUsagePercent = (this.freeTierUsage.storageBytes / this.freeTierUsage.monthlyLimits.storageBytes) * 100
    this.addMetric({
      MetricName: 'FreeTierStorageUsage',
      Value: storageUsagePercent,
      Unit: 'Percent',
      Dimensions: dimensions,
      Timestamp: new Date()
    })

    // Check free tier alerts
    this.checkFreeTierAlerts()
  }

  /**
   * Get comprehensive analytics
   */
  getAnalytics(timeRange: number = 3600000): { // Default 1 hour
    operations: any
    userActivity: any
    systemHealth: any
    freeTier: any
    alerts: any
  } {
    const now = Date.now()
    const startTime = now - timeRange

    // Filter metrics by time range
    const recentOperations = this.operationMetrics.filter(m => m.timestamp >= startTime)
    const recentUserActivity = this.userActivityMetrics.filter(m => m.timestamp >= startTime)
    const recentSystemHealth = this.systemHealthMetrics.filter(m => m.timestamp >= startTime)

    // Calculate operation analytics
    const operationAnalytics = this.calculateOperationAnalytics(recentOperations)
    
    // Calculate user activity analytics
    const userActivityAnalytics = this.calculateUserActivityAnalytics(recentUserActivity)
    
    // Calculate system health analytics
    const systemHealthAnalytics = this.calculateSystemHealthAnalytics(recentSystemHealth)
    
    // Get free tier analytics
    const freeTierAnalytics = this.getFreeTierAnalytics()
    
    // Get recent alerts
    const alerts = this.getRecentAlerts()

    return {
      operations: operationAnalytics,
      userActivity: userActivityAnalytics,
      systemHealth: systemHealthAnalytics,
      freeTier: freeTierAnalytics,
      alerts
    }
  }

  /**
   * Private helper methods
   */
  private addMetric(metric: MetricDatum): void {
    this.metricsBuffer.push(metric)
    
    // Flush if buffer is full
    if (this.metricsBuffer.length >= this.BUFFER_SIZE) {
      this.flushMetrics()
    }
  }

  private async flushMetrics(): Promise<void> {
    if (this.metricsBuffer.length === 0) return

    try {
      const command = new PutMetricDataCommand({
        Namespace: this.METRICS_NAMESPACE,
        MetricData: this.metricsBuffer.splice(0, this.BUFFER_SIZE)
      })

      await this.cloudWatchClient.send(command)
    } catch (error) {
      console.error('Failed to flush metrics to CloudWatch:', error)
      // Don't throw - we don't want monitoring to break the application
    }
  }

  private startMetricsFlushTimer(): void {
    setInterval(() => {
      this.flushMetrics()
    }, this.FLUSH_INTERVAL)
  }

  private startCleanupTimer(): void {
    // Clean up old metrics every hour
    setInterval(() => {
      const cutoff = Date.now() - this.METRICS_RETENTION
      
      this.operationMetrics = this.operationMetrics.filter(m => m.timestamp >= cutoff)
      this.userActivityMetrics = this.userActivityMetrics.filter(m => m.timestamp >= cutoff)
      this.systemHealthMetrics = this.systemHealthMetrics.filter(m => m.timestamp >= cutoff)
    }, 3600000) // 1 hour
  }

  private updateFreeTierUsage(readCapacity: number, writeCapacity: number, storageBytes: number = 0): void {
    // Reset monthly counters if needed
    const now = Date.now()
    const monthsSinceReset = (now - this.freeTierUsage.lastReset) / (30 * 24 * 60 * 60 * 1000)
    
    if (monthsSinceReset >= 1) {
      this.freeTierUsage.readCapacityUnits = 0
      this.freeTierUsage.writeCapacityUnits = 0
      this.freeTierUsage.storageBytes = 0
      this.freeTierUsage.lastReset = now
    }

    this.freeTierUsage.readCapacityUnits += readCapacity
    this.freeTierUsage.writeCapacityUnits += writeCapacity
    this.freeTierUsage.storageBytes = Math.max(this.freeTierUsage.storageBytes, storageBytes)
  }

  private checkOperationAlerts(metrics: OperationMetrics): void {
    // Check response time alert
    if (metrics.executionTime > this.alertThresholds.responseTimeThreshold) {
      this.triggerAlert('HIGH_RESPONSE_TIME', {
        operation: metrics.operation,
        executionTime: metrics.executionTime,
        threshold: this.alertThresholds.responseTimeThreshold
      })
    }

    // Check error rate (calculated from recent operations)
    const recentOps = this.operationMetrics.filter(
      m => m.operation === metrics.operation && 
           Date.now() - m.timestamp < 300000 // Last 5 minutes
    )
    
    if (recentOps.length >= 10) { // Only check if we have enough data
      const errorRate = (recentOps.filter(m => !m.success).length / recentOps.length) * 100
      
      if (errorRate > this.alertThresholds.errorRateThreshold) {
        this.triggerAlert('HIGH_ERROR_RATE', {
          operation: metrics.operation,
          errorRate,
          threshold: this.alertThresholds.errorRateThreshold
        })
      }
    }
  }

  private checkSystemHealthAlerts(metrics: SystemHealthMetrics): void {
    if (metrics.errorRate > this.alertThresholds.errorRateThreshold) {
      this.triggerAlert('SYSTEM_HIGH_ERROR_RATE', {
        errorRate: metrics.errorRate,
        threshold: this.alertThresholds.errorRateThreshold
      })
    }

    if (metrics.averageResponseTime > this.alertThresholds.responseTimeThreshold) {
      this.triggerAlert('SYSTEM_HIGH_RESPONSE_TIME', {
        responseTime: metrics.averageResponseTime,
        threshold: this.alertThresholds.responseTimeThreshold
      })
    }
  }

  private checkFreeTierAlerts(): void {
    const readUsagePercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimits.readCapacityUnits) * 100
    const writeUsagePercent = (this.freeTierUsage.writeCapacityUnits / this.freeTierUsage.monthlyLimits.writeCapacityUnits) * 100
    const storageUsagePercent = (this.freeTierUsage.storageBytes / this.freeTierUsage.monthlyLimits.storageBytes) * 100

    if (readUsagePercent > this.alertThresholds.freeTierUsageThreshold) {
      this.triggerAlert('FREE_TIER_READ_LIMIT', {
        usage: readUsagePercent,
        threshold: this.alertThresholds.freeTierUsageThreshold
      })
    }

    if (writeUsagePercent > this.alertThresholds.freeTierUsageThreshold) {
      this.triggerAlert('FREE_TIER_WRITE_LIMIT', {
        usage: writeUsagePercent,
        threshold: this.alertThresholds.freeTierUsageThreshold
      })
    }

    if (storageUsagePercent > this.alertThresholds.freeTierUsageThreshold) {
      this.triggerAlert('FREE_TIER_STORAGE_LIMIT', {
        usage: storageUsagePercent,
        threshold: this.alertThresholds.freeTierUsageThreshold
      })
    }
  }

  private triggerAlert(alertType: string, data: any): void {
    const alert = {
      type: alertType,
      data,
      timestamp: Date.now(),
      severity: this.getAlertSeverity(alertType)
    }

    console.warn(`ALERT [${alert.severity}]: ${alertType}`, data)
    
    // In production, this would send to SNS, Slack, email, etc.
    // For now, just log to console
  }

  private getAlertSeverity(alertType: string): 'low' | 'medium' | 'high' | 'critical' {
    switch (alertType) {
      case 'FREE_TIER_READ_LIMIT':
      case 'FREE_TIER_WRITE_LIMIT':
      case 'FREE_TIER_STORAGE_LIMIT':
        return 'high'
      
      case 'HIGH_ERROR_RATE':
      case 'SYSTEM_HIGH_ERROR_RATE':
        return 'critical'
      
      case 'HIGH_RESPONSE_TIME':
      case 'SYSTEM_HIGH_RESPONSE_TIME':
        return 'medium'
      
      default:
        return 'medium'
    }
  }

  private calculateOperationAnalytics(operations: OperationMetrics[]): any {
    if (operations.length === 0) {
      return {
        totalOperations: 0,
        successRate: 0,
        averageResponseTime: 0,
        operationBreakdown: {},
        errorBreakdown: {}
      }
    }

    const successfulOps = operations.filter(op => op.success)
    const successRate = (successfulOps.length / operations.length) * 100
    const averageResponseTime = operations.reduce((sum, op) => sum + op.executionTime, 0) / operations.length

    // Operation breakdown
    const operationBreakdown: Record<string, number> = {}
    operations.forEach(op => {
      operationBreakdown[op.operation] = (operationBreakdown[op.operation] || 0) + 1
    })

    // Error breakdown
    const errorBreakdown: Record<string, number> = {}
    operations.filter(op => !op.success && op.errorType).forEach(op => {
      errorBreakdown[op.errorType!] = (errorBreakdown[op.errorType!] || 0) + 1
    })

    return {
      totalOperations: operations.length,
      successRate: Math.round(successRate * 100) / 100,
      averageResponseTime: Math.round(averageResponseTime),
      operationBreakdown,
      errorBreakdown
    }
  }

  private calculateUserActivityAnalytics(activities: UserActivityMetrics[]): any {
    if (activities.length === 0) {
      return {
        totalActivities: 0,
        uniqueUsers: 0,
        averageResponseTime: 0,
        endpointBreakdown: {}
      }
    }

    const uniqueUsers = new Set(activities.map(a => a.userId).filter(Boolean)).size
    const averageResponseTime = activities.reduce((sum, a) => sum + a.responseTime, 0) / activities.length

    // Endpoint breakdown
    const endpointBreakdown: Record<string, number> = {}
    activities.forEach(a => {
      endpointBreakdown[a.endpoint] = (endpointBreakdown[a.endpoint] || 0) + 1
    })

    return {
      totalActivities: activities.length,
      uniqueUsers,
      averageResponseTime: Math.round(averageResponseTime),
      endpointBreakdown
    }
  }

  private calculateSystemHealthAnalytics(healthMetrics: SystemHealthMetrics[]): any {
    if (healthMetrics.length === 0) {
      return {
        averageErrorRate: 0,
        averageResponseTime: 0,
        averageActiveConnections: 0
      }
    }

    const averageErrorRate = healthMetrics.reduce((sum, h) => sum + h.errorRate, 0) / healthMetrics.length
    const averageResponseTime = healthMetrics.reduce((sum, h) => sum + h.averageResponseTime, 0) / healthMetrics.length
    const averageActiveConnections = healthMetrics.reduce((sum, h) => sum + h.activeConnections, 0) / healthMetrics.length

    return {
      averageErrorRate: Math.round(averageErrorRate * 100) / 100,
      averageResponseTime: Math.round(averageResponseTime),
      averageActiveConnections: Math.round(averageActiveConnections)
    }
  }

  private getFreeTierAnalytics(): any {
    const readUsagePercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimits.readCapacityUnits) * 100
    const writeUsagePercent = (this.freeTierUsage.writeCapacityUnits / this.freeTierUsage.monthlyLimits.writeCapacityUnits) * 100
    const storageUsagePercent = (this.freeTierUsage.storageBytes / this.freeTierUsage.monthlyLimits.storageBytes) * 100

    return {
      readCapacityUsage: Math.round(readUsagePercent * 100) / 100,
      writeCapacityUsage: Math.round(writeUsagePercent * 100) / 100,
      storageUsage: Math.round(storageUsagePercent * 100) / 100,
      daysRemainingInMonth: Math.max(0, 30 - Math.floor((Date.now() - this.freeTierUsage.lastReset) / (24 * 60 * 60 * 1000)))
    }
  }

  private getRecentAlerts(): any[] {
    // This would return recent alerts from a persistent store
    // For now, return empty array
    return []
  }

  /**
   * Update alert thresholds
   */
  updateAlertThresholds(thresholds: Partial<AlertThresholds>): void {
    this.alertThresholds = { ...this.alertThresholds, ...thresholds }
  }

  /**
   * Get current alert thresholds
   */
  getAlertThresholds(): AlertThresholds {
    return { ...this.alertThresholds }
  }
}

// Export singleton instance
export const dynamoDBMonitoringService = new DynamoDBMonitoringService()
export default dynamoDBMonitoringService