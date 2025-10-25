/**
 * Cost monitoring utility for AWS resources
 * Tracks usage patterns and provides cost optimization recommendations
 */

import {
  CloudWatchClient,
  PutMetricDataCommand,
  StandardUnit,
} from '@aws-sdk/client-cloudwatch'
import { logInfo, logWarn } from './logger'

interface CostMetrics {
  lambdaInvocations: number
  lambdaDuration: number
  apiGatewayRequests: number
  s3Operations: number
  cloudWatchLogs: number
  estimatedCost: number
  timestamp: Date
}

interface CostThresholds {
  dailyBudget: number // USD
  monthlyBudget: number // USD
  lambdaInvocationLimit: number // per day
  apiRequestLimit: number // per day
  s3OperationLimit: number // per day
}

class CostMonitor {
  private static instance: CostMonitor
  private cloudWatchClient: CloudWatchClient | null = null
  private costMetrics: CostMetrics[] = []
  private thresholds: CostThresholds
  private enabled: boolean

  private constructor() {
    this.enabled =
      process.env.NODE_ENV !== 'development' &&
      !!process.env.AWS_LAMBDA_FUNCTION_NAME

    // Default cost thresholds (can be overridden via environment variables)
    this.thresholds = {
      dailyBudget: parseFloat(process.env.DAILY_BUDGET || '10'), // $10/day
      monthlyBudget: parseFloat(process.env.MONTHLY_BUDGET || '300'), // $300/month
      lambdaInvocationLimit: parseInt(
        process.env.LAMBDA_INVOCATION_LIMIT || '100000'
      ), // 100k/day
      apiRequestLimit: parseInt(process.env.API_REQUEST_LIMIT || '50000'), // 50k/day
      s3OperationLimit: parseInt(process.env.S3_OPERATION_LIMIT || '10000'), // 10k/day
    }

    if (this.enabled) {
      this.cloudWatchClient = new CloudWatchClient({
        region: process.env.AWS_REGION || 'ap-south-1',
      })
    }
  }

  public static getInstance(): CostMonitor {
    if (!CostMonitor.instance) {
      CostMonitor.instance = new CostMonitor()
    }
    return CostMonitor.instance
  }

  /**
   * Track Lambda invocation for cost monitoring
   */
  public async trackLambdaInvocation(
    duration: number,
    memoryUsed: number
  ): Promise<void> {
    if (!this.enabled) return

    try {
      // Calculate estimated cost for this invocation
      const memoryMB = memoryUsed
      const durationSeconds = duration / 1000
      const gbSeconds = (memoryMB / 1024) * durationSeconds

      // AWS Lambda pricing (approximate, varies by region)
      const costPerGBSecond = 0.0000166667 // $0.0000166667 per GB-second
      const costPerRequest = 0.0000002 // $0.0000002 per request

      const estimatedCost = gbSeconds * costPerGBSecond + costPerRequest

      // Send cost metrics to CloudWatch
      await this.sendCostMetrics(
        'LambdaInvocationCost',
        estimatedCost,
        StandardUnit.None
      )
      await this.sendCostMetrics(
        'LambdaDuration',
        duration,
        StandardUnit.Milliseconds
      )
      await this.sendCostMetrics(
        'LambdaMemoryUsage',
        memoryUsed,
        StandardUnit.Bytes
      )

      // Track in local metrics
      this.updateLocalMetrics({
        lambdaInvocations: 1,
        lambdaDuration: duration,
        estimatedCost,
      })
    } catch (error) {
      logWarn('Failed to track Lambda invocation cost', {
        error: (error as Error).message,
      })
    }
  }

  /**
   * Track API Gateway request for cost monitoring
   */
  public async trackApiRequest(): Promise<void> {
    if (!this.enabled) return

    try {
      // API Gateway pricing (approximate)
      const costPerRequest = 0.0000035 // $0.0000035 per request for first 333 million requests

      await this.sendCostMetrics(
        'ApiGatewayRequestCost',
        costPerRequest,
        StandardUnit.None
      )
      await this.sendCostMetrics('ApiGatewayRequests', 1, StandardUnit.Count)

      this.updateLocalMetrics({
        apiGatewayRequests: 1,
        estimatedCost: costPerRequest,
      })
    } catch (error) {
      logWarn('Failed to track API Gateway request cost', {
        error: (error as Error).message,
      })
    }
  }

  /**
   * Track S3 operation for cost monitoring
   */
  public async trackS3Operation(
    operation: 'GET' | 'PUT' | 'DELETE',
    sizeBytes?: number
  ): Promise<void> {
    if (!this.enabled) return

    try {
      let cost = 0

      // S3 pricing (approximate, varies by region and storage class)
      switch (operation) {
        case 'PUT':
          cost = 0.000005 // $0.000005 per PUT request
          break
        case 'GET':
          cost = 0.0000004 // $0.0000004 per GET request
          break
        case 'DELETE':
          cost = 0 // DELETE requests are free
          break
      }

      // Add storage cost if size is provided
      if (sizeBytes && operation === 'PUT') {
        const sizeGB = sizeBytes / (1024 * 1024 * 1024)
        const storageCostPerGBMonth = 0.023 // $0.023 per GB per month for Standard storage
        const dailyStorageCost = (sizeGB * storageCostPerGBMonth) / 30 // Approximate daily cost
        cost += dailyStorageCost
      }

      await this.sendCostMetrics('S3OperationCost', cost, StandardUnit.None)
      await this.sendCostMetrics('S3Operations', 1, StandardUnit.Count)

      this.updateLocalMetrics({
        s3Operations: 1,
        estimatedCost: cost,
      })
    } catch (error) {
      logWarn('Failed to track S3 operation cost', {
        error: (error as Error).message,
      })
    }
  }

  /**
   * Track CloudWatch Logs usage
   */
  public async trackCloudWatchLogs(logSizeBytes: number): Promise<void> {
    if (!this.enabled) return

    try {
      // CloudWatch Logs pricing (approximate)
      const sizeGB = logSizeBytes / (1024 * 1024 * 1024)
      const costPerGB = 0.5 // $0.50 per GB ingested
      const cost = sizeGB * costPerGB

      await this.sendCostMetrics('CloudWatchLogsCost', cost, StandardUnit.None)
      await this.sendCostMetrics(
        'CloudWatchLogsSize',
        logSizeBytes,
        StandardUnit.Bytes
      )

      this.updateLocalMetrics({
        cloudWatchLogs: logSizeBytes,
        estimatedCost: cost,
      })
    } catch (error) {
      logWarn('Failed to track CloudWatch Logs cost', {
        error: (error as Error).message,
      })
    }
  }

  /**
   * Send cost metrics to CloudWatch
   */
  private async sendCostMetrics(
    metricName: string,
    value: number,
    unit: StandardUnit
  ): Promise<void> {
    if (!this.cloudWatchClient) return

    try {
      const command = new PutMetricDataCommand({
        Namespace: 'SrujanaOnline/Costs',
        MetricData: [
          {
            MetricName: metricName,
            Value: value,
            Unit: unit,
            Dimensions: [
              {
                Name: 'Environment',
                Value: process.env.NODE_ENV || 'development',
              },
              {
                Name: 'Service',
                Value: 'Backend',
              },
            ],
            Timestamp: new Date(),
          },
        ],
      })

      await this.cloudWatchClient.send(command)
    } catch (error) {
      logWarn(`Failed to send cost metric ${metricName}`, {
        error: (error as Error).message,
      })
    }
  }

  /**
   * Update local cost metrics
   */
  private updateLocalMetrics(metrics: Partial<CostMetrics>): void {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    // Find or create today's metrics
    let todayMetrics = this.costMetrics.find(
      m => m.timestamp.getTime() === today.getTime()
    )

    if (!todayMetrics) {
      todayMetrics = {
        lambdaInvocations: 0,
        lambdaDuration: 0,
        apiGatewayRequests: 0,
        s3Operations: 0,
        cloudWatchLogs: 0,
        estimatedCost: 0,
        timestamp: today,
      }
      this.costMetrics.push(todayMetrics)
    }

    // Update metrics
    if (metrics.lambdaInvocations)
      todayMetrics.lambdaInvocations += metrics.lambdaInvocations
    if (metrics.lambdaDuration)
      todayMetrics.lambdaDuration += metrics.lambdaDuration
    if (metrics.apiGatewayRequests)
      todayMetrics.apiGatewayRequests += metrics.apiGatewayRequests
    if (metrics.s3Operations) todayMetrics.s3Operations += metrics.s3Operations
    if (metrics.cloudWatchLogs)
      todayMetrics.cloudWatchLogs += metrics.cloudWatchLogs
    if (metrics.estimatedCost)
      todayMetrics.estimatedCost += metrics.estimatedCost

    // Keep only last 30 days of metrics
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    this.costMetrics = this.costMetrics.filter(
      m => m.timestamp >= thirtyDaysAgo
    )

    // Check thresholds
    this.checkCostThresholds(todayMetrics)
  }

  /**
   * Check if cost thresholds are exceeded
   */
  private checkCostThresholds(todayMetrics: CostMetrics): void {
    const warnings: string[] = []

    // Check daily budget
    if (todayMetrics.estimatedCost >= this.thresholds.dailyBudget) {
      warnings.push(
        `Daily budget exceeded: $${todayMetrics.estimatedCost.toFixed(4)} >= $${this.thresholds.dailyBudget}`
      )
    }

    // Check Lambda invocation limit
    if (
      todayMetrics.lambdaInvocations >= this.thresholds.lambdaInvocationLimit
    ) {
      warnings.push(
        `Lambda invocation limit exceeded: ${todayMetrics.lambdaInvocations} >= ${this.thresholds.lambdaInvocationLimit}`
      )
    }

    // Check API request limit
    if (todayMetrics.apiGatewayRequests >= this.thresholds.apiRequestLimit) {
      warnings.push(
        `API request limit exceeded: ${todayMetrics.apiGatewayRequests} >= ${this.thresholds.apiRequestLimit}`
      )
    }

    // Check S3 operation limit
    if (todayMetrics.s3Operations >= this.thresholds.s3OperationLimit) {
      warnings.push(
        `S3 operation limit exceeded: ${todayMetrics.s3Operations} >= ${this.thresholds.s3OperationLimit}`
      )
    }

    // Log warnings
    warnings.forEach(warning => {
      logWarn('Cost threshold exceeded', { warning, todayMetrics })
    })

    // Check monthly budget
    const monthlySpend = this.getMonthlySpend()
    if (monthlySpend >= this.thresholds.monthlyBudget) {
      logWarn('Monthly budget exceeded', {
        monthlySpend: `$${monthlySpend.toFixed(2)}`,
        budget: `$${this.thresholds.monthlyBudget}`,
        todayMetrics,
      })
    }
  }

  /**
   * Get current month's estimated spend
   */
  private getMonthlySpend(): number {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

    return this.costMetrics
      .filter(m => m.timestamp >= monthStart)
      .reduce((sum, m) => sum + m.estimatedCost, 0)
  }

  /**
   * Get cost statistics
   */
  public getCostStatistics(days: number = 7): {
    totalCost: number
    dailyAverage: number
    breakdown: {
      lambda: number
      apiGateway: number
      s3: number
      cloudWatchLogs: number
    }
    usage: {
      lambdaInvocations: number
      apiRequests: number
      s3Operations: number
    }
    projectedMonthlyCost: number
  } {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    const recentMetrics = this.costMetrics.filter(
      m => m.timestamp >= cutoffDate
    )

    const totalCost = recentMetrics.reduce((sum, m) => sum + m.estimatedCost, 0)
    const dailyAverage = totalCost / Math.max(days, 1)

    // Rough breakdown (this would be more accurate with detailed tracking)
    const breakdown = {
      lambda: totalCost * 0.6, // Estimate 60% Lambda costs
      apiGateway: totalCost * 0.2, // Estimate 20% API Gateway costs
      s3: totalCost * 0.15, // Estimate 15% S3 costs
      cloudWatchLogs: totalCost * 0.05, // Estimate 5% CloudWatch Logs costs
    }

    const usage = {
      lambdaInvocations: recentMetrics.reduce(
        (sum, m) => sum + m.lambdaInvocations,
        0
      ),
      apiRequests: recentMetrics.reduce(
        (sum, m) => sum + m.apiGatewayRequests,
        0
      ),
      s3Operations: recentMetrics.reduce((sum, m) => sum + m.s3Operations, 0),
    }

    const projectedMonthlyCost = dailyAverage * 30

    return {
      totalCost,
      dailyAverage,
      breakdown,
      usage,
      projectedMonthlyCost,
    }
  }

  /**
   * Get cost optimization recommendations
   */
  public getCostOptimizationRecommendations(): string[] {
    const recommendations: string[] = []
    const stats = this.getCostStatistics(30)

    // Lambda optimization recommendations
    if (stats.usage.lambdaInvocations > 1000000) {
      // 1M invocations per month
      recommendations.push(
        'Consider using provisioned concurrency for frequently accessed functions to reduce cold start costs'
      )
    }

    if (stats.projectedMonthlyCost > this.thresholds.monthlyBudget * 0.8) {
      recommendations.push(
        'Projected monthly cost is approaching budget limit - consider optimizing resource usage'
      )
    }

    if (stats.breakdown.lambda > stats.totalCost * 0.7) {
      recommendations.push(
        'Lambda costs are high - consider optimizing function memory allocation and execution time'
      )
    }

    if (stats.breakdown.s3 > stats.totalCost * 0.3) {
      recommendations.push(
        'S3 costs are high - consider using lifecycle policies to transition to cheaper storage classes'
      )
    }

    if (stats.breakdown.cloudWatchLogs > stats.totalCost * 0.1) {
      recommendations.push(
        'CloudWatch Logs costs are high - consider reducing log retention period or log verbosity'
      )
    }

    return recommendations
  }

  /**
   * Update cost thresholds
   */
  public updateThresholds(newThresholds: Partial<CostThresholds>): void {
    this.thresholds = { ...this.thresholds, ...newThresholds }
    logInfo('Cost thresholds updated', { thresholds: this.thresholds })
  }

  /**
   * Get current configuration
   */
  public getConfiguration(): {
    enabled: boolean
    thresholds: CostThresholds
    metricsCount: number
  } {
    return {
      enabled: this.enabled,
      thresholds: this.thresholds,
      metricsCount: this.costMetrics.length,
    }
  }
}

// Export singleton instance
export const costMonitor = CostMonitor.getInstance()

export default costMonitor
