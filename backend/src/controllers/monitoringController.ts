import { Request, Response } from 'express'
import { asyncHandler } from '../middleware/errorHandler'
import { dynamoDBErrorHandler } from '../services/DynamoDBErrorHandler'
import { dynamoDBMonitoringService } from '../services/DynamoDBMonitoringService'
import { dynamoDBPerformanceOptimizer } from '../services/DynamoDBPerformanceOptimizer'

// Get performance analytics
export const getPerformanceAnalytics = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const analytics = dynamoDBPerformanceOptimizer.getPerformanceAnalytics()
    
    res.json({
      success: true,
      data: analytics
    })
  }
)

// Get error analytics
export const getErrorAnalytics = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const analytics = dynamoDBErrorHandler.getErrorAnalytics()
    
    res.json({
      success: true,
      data: analytics
    })
  }
)

// Get monitoring analytics
export const getMonitoringAnalytics = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const timeRange = parseInt(req.query.timeRange as string) || 3600000 // 1 hour default
    const analytics = dynamoDBMonitoringService.getAnalytics(timeRange)
    
    res.json({
      success: true,
      data: analytics
    })
  }
)

// Health check endpoint
export const healthCheck = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const performanceStats = dynamoDBPerformanceOptimizer.getPerformanceAnalytics()
    const errorStats = dynamoDBErrorHandler.getErrorAnalytics()
    
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      performance: {
        cacheHitRate: performanceStats.cacheStats.hitRate,
        freeTierUsage: performanceStats.freeTierUsage.percentageUsed,
        averageResponseTime: performanceStats.queryPerformance.averageExecutionTime
      },
      errors: {
        totalErrors: errorStats.metrics.errorCount,
        recentErrors: errorStats.recentErrors.length
      }
    }
    
    res.json({
      success: true,
      data: health
    })
  }
)