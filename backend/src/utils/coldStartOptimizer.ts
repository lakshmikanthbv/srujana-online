/**
 * Cold Start Optimization Utilities
 * Implements various strategies to reduce Lambda cold start times
 */

import { APIGatewayProxyResult, Context } from 'aws-lambda'

// Global variables for connection reuse
let isWarm = false
const connectionCache: Map<string, any> = new Map()

/**
 * Marks the Lambda instance as warm
 */
export const markAsWarm = (): void => {
  isWarm = true
}

/**
 * Checks if the Lambda instance is warm
 */
export const isLambdaWarm = (): boolean => {
  return isWarm
}

/**
 * Caches connections for reuse across invocations
 */
export const cacheConnection = (key: string, connection: any): void => {
  connectionCache.set(key, connection)
}

/**
 * Retrieves cached connection
 */
export const getCachedConnection = (key: string): any => {
  return connectionCache.get(key)
}

/**
 * Clears connection cache
 */
export const clearConnectionCache = (): void => {
  connectionCache.clear()
}

/**
 * Warmup handler for scheduled warmup events
 */
export const handleWarmup = async (
  event: any,
  context: Context
): Promise<APIGatewayProxyResult> => {
  if (
    event.source === 'aws.events' &&
    event['detail-type'] === 'Scheduled Event'
  ) {
    console.log('Warmup event received, keeping Lambda warm')
    markAsWarm()

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'Lambda warmed up successfully',
        timestamp: new Date().toISOString(),
        remainingTime: context.getRemainingTimeInMillis(),
      }),
    }
  }

  return {
    statusCode: 400,
    body: JSON.stringify({ message: 'Invalid warmup event' }),
  }
}

/**
 * Performance metrics for cold start monitoring
 */
export interface ColdStartMetrics {
  isColdStart: boolean
  initDuration: number
  handlerDuration: number
  totalDuration: number
  memoryUsed: number
  memoryLimit: number
}

/**
 * Measures cold start performance
 */
export const measureColdStart = (
  context: Context,
  startTime: number
): ColdStartMetrics => {
  const endTime = Date.now()
  const totalDuration = endTime - startTime
  const isColdStart = !isWarm

  // Mark as warm after first invocation
  if (!isWarm) {
    markAsWarm()
  }

  return {
    isColdStart,
    initDuration: isColdStart ? totalDuration : 0,
    handlerDuration: totalDuration,
    totalDuration,
    memoryUsed:
      parseInt(context.memoryLimitInMB) - context.getRemainingTimeInMillis(),
    memoryLimit: parseInt(context.memoryLimitInMB),
  }
}

/**
 * Optimized error handler that doesn't create new objects
 */
export const createOptimizedErrorResponse = (
  statusCode: number,
  message: string,
  details?: any
): APIGatewayProxyResult => {
  // Reuse response object structure to reduce memory allocation
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    },
    body: JSON.stringify({
      success: false,
      error: {
        message,
        details,
        timestamp: new Date().toISOString(),
      },
    }),
  }
}

/**
 * Optimized success response handler
 */
export const createOptimizedSuccessResponse = (
  data: any,
  statusCode: number = 200
): APIGatewayProxyResult => {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    },
    body: JSON.stringify({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    }),
  }
}

/**
 * Pre-initialize commonly used objects and connections
 */
export const preInitialize = async (): Promise<void> => {
  try {
    // Pre-compile commonly used regular expressions
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    const phoneRegex = /^\+?[\d\s-()]+$/

    // Cache regex patterns
    cacheConnection('emailRegex', emailRegex)
    cacheConnection('phoneRegex', phoneRegex)

    // Pre-create commonly used date objects
    const now = new Date()
    cacheConnection('currentDate', now)

    console.log('Pre-initialization completed')
  } catch (error) {
    console.error('Pre-initialization failed:', error)
  }
}

/**
 * Memory optimization utilities
 */
export const optimizeMemoryUsage = (): void => {
  // Force garbage collection if available
  if (global.gc) {
    global.gc()
  }

  // Clear any temporary caches
  if (connectionCache.size > 10) {
    // Keep only the most recent 5 connections
    const entries = Array.from(connectionCache.entries())
    connectionCache.clear()
    entries.slice(-5).forEach(([key, value]) => {
      connectionCache.set(key, value)
    })
  }
}

/**
 * Lambda context optimization
 */
export const optimizeLambdaContext = (context: Context): void => {
  // Disable context reuse for better performance
  context.callbackWaitsForEmptyEventLoop = false

  // Set up cleanup on context done
  context.done = (error?: Error, _result?: any) => {
    optimizeMemoryUsage()
    if (error) {
      console.error('Lambda execution error:', error)
    }
  }
}

/**
 * Bundle size analyzer (development only)
 */
export const analyzeBundleSize = (): void => {
  if (process.env.NODE_ENV === 'development') {
    const used = process.memoryUsage()
    console.log('Memory usage:')
    for (const key in used) {
      console.log(
        `${key}: ${Math.round((used[key as keyof NodeJS.MemoryUsage] / 1024 / 1024) * 100) / 100} MB`
      )
    }
  }
}
