/**
 * Error tracking and alerting system
 * Provides comprehensive error monitoring with CloudWatch integration
 */

import {
    CloudWatchClient,
    PutMetricDataCommand,
    StandardUnit,
} from '@aws-sdk/client-cloudwatch'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { logError, logInfo, logWarn } from './logger'

export interface ErrorMetrics {
  errorType: string
  errorMessage: string
  endpoint?: string
  method?: string
  statusCode?: number
  userId?: string
  requestId?: string
  stack?: string
  timestamp: Date
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  environment: string
  functionName?: string
  memoryUsed?: number
  duration?: number
}

export interface AlertThresholds {
  errorRate: number // Percentage (0-100)
  criticalErrorCount: number // Count per time window
  responseTimeThreshold: number // Milliseconds
  memoryThreshold: number // Percentage (0-100)
  timeWindow: number // Minutes
}

class ErrorTracker {
  private static instance: ErrorTracker
  private cloudWatchClient: CloudWatchClient | null = null
  private snsClient: SNSClient | null = null
  private errorBuffer: ErrorMetrics[] = []
  private alertThresholds: AlertThresholds
  private lastAlertTime: Map<string, Date> = new Map()
  private alertCooldownMinutes = 15 // Prevent alert spam
  private enabled: boolean

  private constructor() {
    this.enabled =
      process.env.NODE_ENV !== 'development' &&
      !!process.env.AWS_LAMBDA_FUNCTION_NAME

    this.alertThresholds = {
      errorRate: parseFloat(process.env.ERROR_RATE_THRESHOLD || '5'), // 5%
      criticalErrorCount: parseInt(
        process.env.CRITICAL_ERROR_THRESHOLD || '10'
      ), // 10 errors
      responseTimeThreshold: parseInt(
        process.env.RESPONSE_TIME_THRESHOLD || '5000'
      ), // 5 seconds
      memoryThreshold: parseFloat(process.env.MEMORY_THRESHOLD || '80'), // 80%
      timeWindow: parseInt(process.env.ALERT_TIME_WINDOW || '15'), // 15 minutes
    }

    if (this.enabled) {
      const region = process.env.AWS_REGION || 'ap-south-1'
      this.cloudWatchClient = new CloudWatchClient({ region })

      if (process.env.SNS_ALERT_TOPIC_ARN) {
        this.snsClient = new SNSClient({ region })
      }
    }
  }

  public static getInstance(): ErrorTracker {
    if (!ErrorTracker.instance) {
      ErrorTracker.instance = new ErrorTracker()
    }
    return ErrorTracker.instance
  }

  /**
   * Track an error occurrence
   */
  public async trackError(
    error: Error,
    context: {
      endpoint?: string
      method?: string
      statusCode?: number
      userId?: string
      requestId?: string
      duration?: number
    } = {}
  ): Promise<void> {
    const severity = this.determineSeverity(error, context)

    const errorMetrics: ErrorMetrics = {
      errorType: error.name || 'UnknownError',
      errorMessage: error.message,
      stack: error.stack,
      timestamp: new Date(),
      severity,
      environment: process.env.NODE_ENV || 'development',
      functionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
      memoryUsed: process.memoryUsage().heapUsed / 1024 / 1024, // MB
      ...context,
    }

    // Add to buffer
    this.errorBuffer.push(errorMetrics)

    // Keep buffer size manageable
    if (this.errorBuffer.length > 100) {
      this.errorBuffer = this.errorBuffer.slice(-50)
    }

    // Log the error
    logError('Error tracked', error, {
      severity,
      endpoint: context.endpoint,
      method: context.method,
      statusCode: context.statusCode,
      userId: context.userId,
      requestId: context.requestId,
    })

    // Send metrics to CloudWatch
    await this.sendErrorMetrics(errorMetrics)

    // Check if alert should be triggered
    await this.checkAlertThresholds()
  }

  /**
   * Determine error severity based on error type and context
   */
  private determineSeverity(
    error: Error,
    context: { statusCode?: number; endpoint?: string }
  ): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    // Critical errors
    if (
      error.name === 'DynamoDBServiceException' ||
      error.name === 'ResourceNotFoundException' ||
      error.message.includes('ECONNREFUSED') ||
      error.message.includes('timeout') ||
      context.statusCode === 500
    ) {
      return 'CRITICAL'
    }

    // High severity errors
    if (
      error.name === 'JsonWebTokenError' ||
      error.name === 'TokenExpiredError' ||
      context.statusCode === 401 ||
      context.statusCode === 403 ||
      context.endpoint?.includes('/auth')
    ) {
      return 'HIGH'
    }

    // Medium severity errors
    if (
      error.name === 'ValidationError' ||
      error.name === 'CastError' ||
      context.statusCode === 400 ||
      context.statusCode === 404
    ) {
      return 'MEDIUM'
    }

    // Default to low severity
    return 'LOW'
  }

  /**
   * Send error metrics to CloudWatch
   */
  private async sendErrorMetrics(errorMetrics: ErrorMetrics): Promise<void> {
    if (!this.cloudWatchClient || !this.enabled) {
      return
    }

    try {
      const metricData: any[] = [
        {
          MetricName: 'ErrorCount',
          Value: 1,
          Unit: StandardUnit.Count,
          Dimensions: [
            { Name: 'Environment', Value: errorMetrics.environment },
            { Name: 'ErrorType', Value: errorMetrics.errorType },
            { Name: 'Severity', Value: errorMetrics.severity },
          ],
          Timestamp: errorMetrics.timestamp,
        },
        {
          MetricName: 'ErrorRate',
          Value: this.calculateErrorRate(),
          Unit: StandardUnit.Percent,
          Dimensions: [
            { Name: 'Environment', Value: errorMetrics.environment },
            {
              Name: 'FunctionName',
              Value: errorMetrics.functionName || 'unknown',
            },
          ],
          Timestamp: errorMetrics.timestamp,
        },
      ]

      // Add endpoint-specific metrics if available
      if (errorMetrics.endpoint) {
        metricData.push({
          MetricName: 'EndpointErrors',
          Value: 1,
          Unit: StandardUnit.Count,
          Dimensions: [
            { Name: 'Environment', Value: errorMetrics.environment },
            { Name: 'Endpoint', Value: errorMetrics.endpoint },
            { Name: 'Method', Value: errorMetrics.method || 'unknown' },
          ],
          Timestamp: errorMetrics.timestamp,
        })
      }

      // Add memory usage if available
      if (errorMetrics.memoryUsed) {
        metricData.push({
          MetricName: 'ErrorMemoryUsage',
          Value: errorMetrics.memoryUsed,
          Unit: StandardUnit.None,
          Dimensions: [
            { Name: 'Environment', Value: errorMetrics.environment },
            { Name: 'ErrorType', Value: errorMetrics.errorType },
          ],
          Timestamp: errorMetrics.timestamp,
        })
      }

      const command = new PutMetricDataCommand({
        Namespace: 'SrujanaOnline/Errors',
        MetricData: metricData,
      })

      await this.cloudWatchClient.send(command)
    } catch (error) {
      logError('Failed to send error metrics to CloudWatch', error as Error)
    }
  }

  /**
   * Calculate current error rate
   */
  private calculateErrorRate(): number {
    const now = new Date()
    const timeWindow = this.alertThresholds.timeWindow * 60 * 1000 // Convert to milliseconds
    const recentErrors = this.errorBuffer.filter(
      error => now.getTime() - error.timestamp.getTime() < timeWindow
    )

    // Simple calculation - in production, this would be more sophisticated
    const totalRequests = Math.max(recentErrors.length * 10, 100) // Estimate
    return (recentErrors.length / totalRequests) * 100
  }

  /**
   * Check if alert thresholds are exceeded
   */
  private async checkAlertThresholds(): Promise<void> {
    const now = new Date()
    const timeWindow = this.alertThresholds.timeWindow * 60 * 1000

    // Get recent errors
    const recentErrors = this.errorBuffer.filter(
      error => now.getTime() - error.timestamp.getTime() < timeWindow
    )

    // Check critical error count
    const criticalErrors = recentErrors.filter(
      error => error.severity === 'CRITICAL'
    )
    if (criticalErrors.length >= this.alertThresholds.criticalErrorCount) {
      await this.sendAlert('CRITICAL_ERROR_THRESHOLD', {
        count: criticalErrors.length,
        threshold: this.alertThresholds.criticalErrorCount,
        timeWindow: this.alertThresholds.timeWindow,
        errors: criticalErrors.slice(0, 5), // Include first 5 errors
      })
    }

    // Check error rate
    const errorRate = this.calculateErrorRate()
    if (errorRate >= this.alertThresholds.errorRate) {
      await this.sendAlert('HIGH_ERROR_RATE', {
        currentRate: errorRate,
        threshold: this.alertThresholds.errorRate,
        timeWindow: this.alertThresholds.timeWindow,
        errorCount: recentErrors.length,
      })
    }

    // Check for repeated errors (same error type occurring frequently)
    const errorTypeCounts = recentErrors.reduce(
      (acc, error) => {
        acc[error.errorType] = (acc[error.errorType] || 0) + 1
        return acc
      },
      {} as Record<string, number>
    )

    for (const [errorType, count] of Object.entries(errorTypeCounts)) {
      if (count >= 5) {
        // 5 of the same error type
        await this.sendAlert('REPEATED_ERROR', {
          errorType,
          count,
          timeWindow: this.alertThresholds.timeWindow,
          recentOccurrences: recentErrors
            .filter(e => e.errorType === errorType)
            .slice(0, 3),
        })
      }
    }
  }

  /**
   * Send alert notification
   */
  private async sendAlert(alertType: string, data: any): Promise<void> {
    const alertKey = `${alertType}_${JSON.stringify(data).substring(0, 50)}`
    const lastAlert = this.lastAlertTime.get(alertKey)
    const now = new Date()

    // Check cooldown period
    if (
      lastAlert &&
      now.getTime() - lastAlert.getTime() <
        this.alertCooldownMinutes * 60 * 1000
    ) {
      return // Skip alert due to cooldown
    }

    this.lastAlertTime.set(alertKey, now)

    const alertMessage = this.formatAlertMessage(alertType, data)

    logWarn(`Alert triggered: ${alertType}`, {
      alertType,
      data,
      environment: process.env.NODE_ENV,
    })

    // Send SNS notification if configured
    if (this.snsClient && process.env.SNS_ALERT_TOPIC_ARN) {
      try {
        const command = new PublishCommand({
          TopicArn: process.env.SNS_ALERT_TOPIC_ARN,
          Subject: `Srujana Online Alert: ${alertType}`,
          Message: alertMessage,
        })

        await this.snsClient.send(command)
        logInfo('Alert sent via SNS', { alertType })
      } catch (error) {
        logError('Failed to send SNS alert', error as Error, { alertType })
      }
    }
  }

  /**
   * Format alert message for notifications
   */
  private formatAlertMessage(alertType: string, data: any): string {
    const environment = process.env.NODE_ENV || 'development'
    const functionName = process.env.AWS_LAMBDA_FUNCTION_NAME || 'local'
    const timestamp = new Date().toISOString()

    let message = `🚨 Srujana Online Alert\n\n`
    message += `Environment: ${environment}\n`
    message += `Function: ${functionName}\n`
    message += `Time: ${timestamp}\n`
    message += `Alert Type: ${alertType}\n\n`

    switch (alertType) {
      case 'CRITICAL_ERROR_THRESHOLD':
        message += `Critical Error Threshold Exceeded!\n`
        message += `Count: ${data.count} errors in ${data.timeWindow} minutes\n`
        message += `Threshold: ${data.threshold}\n\n`
        message += `Recent Critical Errors:\n`
        data.errors.forEach((error: ErrorMetrics, index: number) => {
          message += `${index + 1}. ${error.errorType}: ${error.errorMessage}\n`
        })
        break

      case 'HIGH_ERROR_RATE':
        message += `High Error Rate Detected!\n`
        message += `Current Rate: ${data.currentRate.toFixed(2)}%\n`
        message += `Threshold: ${data.threshold}%\n`
        message += `Error Count: ${data.errorCount} in ${data.timeWindow} minutes\n`
        break

      case 'REPEATED_ERROR':
        message += `Repeated Error Pattern Detected!\n`
        message += `Error Type: ${data.errorType}\n`
        message += `Occurrences: ${data.count} in ${data.timeWindow} minutes\n\n`
        message += `Recent Occurrences:\n`
        data.recentOccurrences.forEach((error: ErrorMetrics, index: number) => {
          message += `${index + 1}. ${error.timestamp.toISOString()}: ${error.errorMessage}\n`
        })
        break

      default:
        message += `Alert Data: ${JSON.stringify(data, null, 2)}\n`
    }

    return message
  }

  /**
   * Get error statistics
   */
  public getErrorStatistics(timeWindowMinutes: number = 60): {
    totalErrors: number
    errorsByType: Record<string, number>
    errorsBySeverity: Record<string, number>
    errorRate: number
    topErrors: ErrorMetrics[]
  } {
    const now = new Date()
    const timeWindow = timeWindowMinutes * 60 * 1000
    const recentErrors = this.errorBuffer.filter(
      error => now.getTime() - error.timestamp.getTime() < timeWindow
    )

    const errorsByType = recentErrors.reduce(
      (acc, error) => {
        acc[error.errorType] = (acc[error.errorType] || 0) + 1
        return acc
      },
      {} as Record<string, number>
    )

    const errorsBySeverity = recentErrors.reduce(
      (acc, error) => {
        acc[error.severity] = (acc[error.severity] || 0) + 1
        return acc
      },
      {} as Record<string, number>
    )

    return {
      totalErrors: recentErrors.length,
      errorsByType,
      errorsBySeverity,
      errorRate: this.calculateErrorRate(),
      topErrors: recentErrors
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, 10),
    }
  }

  /**
   * Clear error buffer (useful for testing)
   */
  public clearErrorBuffer(): void {
    this.errorBuffer = []
    this.lastAlertTime.clear()
  }

  /**
   * Update alert thresholds
   */
  public updateAlertThresholds(thresholds: Partial<AlertThresholds>): void {
    this.alertThresholds = { ...this.alertThresholds, ...thresholds }
    logInfo('Alert thresholds updated', { thresholds: this.alertThresholds })
  }

  /**
   * Get current configuration
   */
  public getConfiguration(): {
    enabled: boolean
    alertThresholds: AlertThresholds
    alertCooldownMinutes: number
    bufferSize: number
  } {
    return {
      enabled: this.enabled,
      alertThresholds: this.alertThresholds,
      alertCooldownMinutes: this.alertCooldownMinutes,
      bufferSize: this.errorBuffer.length,
    }
  }
}

// Export singleton instance
export const errorTracker = ErrorTracker.getInstance()

// Convenience function for tracking errors
export const trackError = async (
  error: Error,
  context?: {
    endpoint?: string
    method?: string
    statusCode?: number
    userId?: string
    requestId?: string
    duration?: number
  }
) => errorTracker.trackError(error, context)

export default errorTracker
