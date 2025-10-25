
export interface ErrorContext {
  operation: string
  tableName?: string
  indexName?: string
  itemId?: string
  userId?: string
  timestamp: number
  requestId?: string
}

export interface ErrorRecoveryOptions {
  maxRetries: number
  retryDelay: number
  exponentialBackoff: boolean
  fallbackStrategy?: 'cache' | 'default' | 'skip'
}

export interface UserFriendlyError {
  message: string
  code: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  userAction?: string
  technicalDetails?: string
  recoverable: boolean
}

export interface ErrorMetrics {
  errorCount: number
  errorsByType: Record<string, number>
  errorsByOperation: Record<string, number>
  lastError: Date
  averageRecoveryTime: number
  successfulRecoveries: number
}

/**
 * Comprehensive error handler for DynamoDB operations
 * 
 * Provides:
 * - User-friendly error messages
 * - Automatic retry logic with exponential backoff
 * - Error recovery mechanisms
 * - Error logging and monitoring
 * - Fallback strategies for critical operations
 */
export class DynamoDBErrorHandler {
  private errorMetrics: ErrorMetrics = {
    errorCount: 0,
    errorsByType: {},
    errorsByOperation: {},
    lastError: new Date(),
    averageRecoveryTime: 0,
    successfulRecoveries: 0
  }

  private errorLog: Array<{
    error: Error
    context: ErrorContext
    userFriendlyError: UserFriendlyError
    timestamp: number
    resolved: boolean
    recoveryTime?: number
  }> = []

  // Default recovery options
  private defaultRecoveryOptions: ErrorRecoveryOptions = {
    maxRetries: 3,
    retryDelay: 1000, // 1 second
    exponentialBackoff: true,
    fallbackStrategy: 'cache'
  }

  /**
   * Handle DynamoDB errors with comprehensive error processing
   */
  async handleError(
    error: Error,
    context: ErrorContext,
    recoveryOptions: Partial<ErrorRecoveryOptions> = {}
  ): Promise<{
    userFriendlyError: UserFriendlyError
    shouldRetry: boolean
    retryDelay: number
    fallbackData?: any
  }> {
    const startTime = Date.now()
    const options = { ...this.defaultRecoveryOptions, ...recoveryOptions }
    
    // Update error metrics
    this.updateErrorMetrics(error, context)
    
    // Convert to user-friendly error
    const userFriendlyError = this.convertToUserFriendlyError(error, context)
    
    // Determine retry strategy
    const retryInfo = this.determineRetryStrategy(error, context, options)
    
    // Log the error
    this.logError(error, context, userFriendlyError, startTime)
    
    // Get fallback data if available
    let fallbackData: any = undefined
    if (!retryInfo.shouldRetry && options.fallbackStrategy) {
      fallbackData = await this.getFallbackData(context, options.fallbackStrategy)
    }

    return {
      userFriendlyError,
      shouldRetry: retryInfo.shouldRetry,
      retryDelay: retryInfo.retryDelay,
      fallbackData
    }
  }

  /**
   * Execute operation with automatic retry and error handling
   */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    context: ErrorContext,
    recoveryOptions: Partial<ErrorRecoveryOptions> = {}
  ): Promise<T> {
    const options = { ...this.defaultRecoveryOptions, ...recoveryOptions }
    let lastError: Error | null = null
    let attempt = 0

    while (attempt <= options.maxRetries) {
      try {
        const result = await operation()
        
        // If we had previous errors but now succeeded, log recovery
        if (attempt > 0) {
          this.logSuccessfulRecovery(context, attempt)
        }
        
        return result
      } catch (error) {
        lastError = error as Error
        attempt++
        
        const errorHandling = await this.handleError(lastError, context, options)
        
        // If we shouldn't retry or reached max attempts, throw with user-friendly error
        if (!errorHandling.shouldRetry || attempt > options.maxRetries) {
          // If we have fallback data, return it instead of throwing
          if (errorHandling.fallbackData !== undefined) {
            console.warn(`Using fallback data for ${context.operation} after ${attempt} attempts`)
            return errorHandling.fallbackData
          }
          
          throw new DynamoDBUserError(
            errorHandling.userFriendlyError.message,
            errorHandling.userFriendlyError.code,
            errorHandling.userFriendlyError.severity,
            lastError
          )
        }
        
        // Wait before retry
        if (errorHandling.retryDelay > 0) {
          await this.sleep(errorHandling.retryDelay)
        }
      }
    }

    // This should never be reached, but just in case
    throw new DynamoDBUserError(
      'Operation failed after maximum retry attempts',
      'MAX_RETRIES_EXCEEDED',
      'high',
      lastError || new Error('Unknown error')
    )
  }

  /**
   * Convert technical DynamoDB errors to user-friendly messages
   */
  private convertToUserFriendlyError(error: Error, context: ErrorContext): UserFriendlyError {
    const errorName = error.name || 'UnknownError'
    const errorMessage = error.message || 'An unknown error occurred'

    switch (errorName) {
      case 'ResourceNotFoundException':
        return {
          message: this.getResourceNotFoundMessage(context),
          code: 'RESOURCE_NOT_FOUND',
          severity: 'medium',
          userAction: 'Please try refreshing the page or contact support if the problem persists.',
          technicalDetails: errorMessage,
          recoverable: false
        }

      case 'ConditionalCheckFailedException':
        return {
          message: this.getConditionalCheckMessage(context),
          code: 'CONFLICT',
          severity: 'medium',
          userAction: 'The item may have been modified by another user. Please refresh and try again.',
          technicalDetails: errorMessage,
          recoverable: true
        }

      case 'ProvisionedThroughputExceededException':
        return {
          message: 'The system is currently experiencing high traffic. Please try again in a moment.',
          code: 'RATE_LIMIT',
          severity: 'medium',
          userAction: 'Please wait a few seconds and try again.',
          technicalDetails: errorMessage,
          recoverable: true
        }

      case 'ThrottlingException':
        return {
          message: 'Too many requests. Please slow down and try again.',
          code: 'THROTTLED',
          severity: 'medium',
          userAction: 'Please wait a moment before trying again.',
          technicalDetails: errorMessage,
          recoverable: true
        }

      case 'ValidationException':
        return {
          message: this.getValidationMessage(context, errorMessage),
          code: 'VALIDATION_ERROR',
          severity: 'low',
          userAction: 'Please check your input and try again.',
          technicalDetails: errorMessage,
          recoverable: false
        }

      case 'ItemCollectionSizeLimitExceededException':
        return {
          message: 'Cannot add more items to this collection. The size limit has been reached.',
          code: 'SIZE_LIMIT',
          severity: 'high',
          userAction: 'Please contact support to increase the limit.',
          technicalDetails: errorMessage,
          recoverable: false
        }

      case 'RequestLimitExceeded':
        return {
          message: 'Too many requests. The system is temporarily overloaded.',
          code: 'REQUEST_LIMIT',
          severity: 'high',
          userAction: 'Please try again later.',
          technicalDetails: errorMessage,
          recoverable: true
        }

      case 'InternalServerError':
        return {
          message: 'An internal server error occurred. Our team has been notified.',
          code: 'INTERNAL_ERROR',
          severity: 'critical',
          userAction: 'Please try again later or contact support if the problem persists.',
          technicalDetails: errorMessage,
          recoverable: true
        }

      case 'ServiceUnavailableException':
        return {
          message: 'The service is temporarily unavailable. Please try again later.',
          code: 'SERVICE_UNAVAILABLE',
          severity: 'high',
          userAction: 'Please try again in a few minutes.',
          technicalDetails: errorMessage,
          recoverable: true
        }

      case 'NetworkingError':
      case 'TimeoutError':
        return {
          message: 'Network connection issue. Please check your internet connection.',
          code: 'NETWORK_ERROR',
          severity: 'medium',
          userAction: 'Please check your internet connection and try again.',
          technicalDetails: errorMessage,
          recoverable: true
        }

      default:
        return {
          message: 'An unexpected error occurred. Please try again or contact support.',
          code: 'UNKNOWN_ERROR',
          severity: 'medium',
          userAction: 'Please try again or contact support if the problem persists.',
          technicalDetails: `${errorName}: ${errorMessage}`,
          recoverable: true
        }
    }
  }

  /**
   * Determine retry strategy based on error type and context
   */
  private determineRetryStrategy(
    error: Error,
    context: ErrorContext,
    options: ErrorRecoveryOptions
  ): {
    shouldRetry: boolean
    retryDelay: number
  } {
    const errorName = error.name || 'UnknownError'
    
    // Non-retryable errors
    const nonRetryableErrors = [
      'ResourceNotFoundException',
      'ValidationException',
      'ItemCollectionSizeLimitExceededException',
      'ConditionalCheckFailedException' // Usually indicates business logic issue
    ]

    if (nonRetryableErrors.includes(errorName)) {
      return { shouldRetry: false, retryDelay: 0 }
    }

    // Retryable errors with different strategies
    let baseDelay = options.retryDelay
    const shouldRetry = true

    switch (errorName) {
      case 'ProvisionedThroughputExceededException':
      case 'ThrottlingException':
        // Longer delays for throttling
        baseDelay = Math.max(options.retryDelay, 2000)
        break

      case 'RequestLimitExceeded':
        // Even longer delays for request limits
        baseDelay = Math.max(options.retryDelay, 5000)
        break

      case 'InternalServerError':
      case 'ServiceUnavailableException':
        // Moderate delays for server errors
        baseDelay = Math.max(options.retryDelay, 3000)
        break

      case 'NetworkingError':
      case 'TimeoutError':
        // Quick retries for network issues
        baseDelay = Math.max(options.retryDelay, 500)
        break

      default:
        // Default retry strategy
        break
    }

    // Apply exponential backoff if enabled
    if (options.exponentialBackoff) {
      const attempt = this.getAttemptCount(context)
      baseDelay = baseDelay * Math.pow(2, attempt - 1)
      
      // Cap the delay at 30 seconds
      baseDelay = Math.min(baseDelay, 30000)
    }

    // Add jitter to prevent thundering herd
    const jitter = Math.random() * 0.3 * baseDelay
    const retryDelay = Math.floor(baseDelay + jitter)

    return { shouldRetry, retryDelay }
  }

  /**
   * Get fallback data based on strategy
   */
  private async getFallbackData(context: ErrorContext, strategy: string): Promise<any> {
    switch (strategy) {
      case 'cache':
        // Return cached data if available
        return this.getCachedFallbackData(context)
      
      case 'default':
        // Return default/empty data structure
        return this.getDefaultFallbackData(context)
      
      case 'skip':
        // Return undefined to indicate operation should be skipped
        return undefined
      
      default:
        return undefined
    }
  }

  /**
   * Get cached fallback data
   */
  private getCachedFallbackData(context: ErrorContext): any {
    // This would integrate with the performance optimizer's cache
    // For now, return basic fallback structures
    
    switch (context.operation) {
      case 'listSongs':
        return {
          Items: [],
          Count: 0,
          LastEvaluatedKey: undefined
        }
      
      case 'searchSongs':
        return {
          Items: [],
          Count: 0,
          LastEvaluatedKey: undefined
        }
      
      case 'getCategoryStats':
        return {
          Items: [
            { category: 'Bhava Geete', songCount: 0 },
            { category: 'Janapada Geete', songCount: 0 },
            { category: 'Devara Naama', songCount: 0 },
            { category: 'Tatva Geete', songCount: 0 },
            { category: 'Desha Bhakti Geete', songCount: 0 },
            { category: 'Others', songCount: 0 }
          ]
        }
      
      default:
        return undefined
    }
  }

  /**
   * Get default fallback data
   */
  private getDefaultFallbackData(context: ErrorContext): any {
    return this.getCachedFallbackData(context) // Same as cache for now
  }

  /**
   * Context-specific error messages
   */
  private getResourceNotFoundMessage(context: ErrorContext): string {
    switch (context.operation) {
      case 'getSong':
        return 'The requested song could not be found.'
      case 'getUser':
        return 'User account not found.'
      case 'listSongs':
        return 'No songs are available at the moment.'
      default:
        return 'The requested resource could not be found.'
    }
  }

  private getConditionalCheckMessage(context: ErrorContext): string {
    switch (context.operation) {
      case 'createSong':
        return 'A song with this information already exists.'
      case 'updateSong':
        return 'The song has been modified by another user. Please refresh and try again.'
      case 'deleteSong':
        return 'The song has already been deleted or modified.'
      default:
        return 'The operation could not be completed due to a conflict.'
    }
  }

  private getValidationMessage(_context: ErrorContext, technicalMessage: string): string {
    // Extract useful information from technical validation messages
    if (technicalMessage.includes('required')) {
      return 'Some required information is missing. Please check your input.'
    }
    
    if (technicalMessage.includes('invalid')) {
      return 'Some of the provided information is invalid. Please check your input.'
    }
    
    if (technicalMessage.includes('length')) {
      return 'Some text fields are too long or too short. Please adjust your input.'
    }
    
    return 'The provided information is not valid. Please check your input and try again.'
  }

  /**
   * Utility methods
   */
  private updateErrorMetrics(error: Error, context: ErrorContext): void {
    this.errorMetrics.errorCount++
    this.errorMetrics.lastError = new Date()
    
    const errorType = error.name || 'UnknownError'
    this.errorMetrics.errorsByType[errorType] = (this.errorMetrics.errorsByType[errorType] || 0) + 1
    this.errorMetrics.errorsByOperation[context.operation] = (this.errorMetrics.errorsByOperation[context.operation] || 0) + 1
  }

  private logError(
    error: Error,
    context: ErrorContext,
    userFriendlyError: UserFriendlyError,
    startTime: number
  ): void {
    const logEntry = {
      error,
      context,
      userFriendlyError,
      timestamp: startTime,
      resolved: false
    }

    this.errorLog.push(logEntry)
    
    // Keep only last 1000 errors to prevent memory bloat
    if (this.errorLog.length > 1000) {
      this.errorLog.splice(0, this.errorLog.length - 1000)
    }

    // Log to console for debugging (in production, this would go to CloudWatch)
    console.error('DynamoDB Error:', {
      operation: context.operation,
      errorType: error.name,
      message: userFriendlyError.message,
      severity: userFriendlyError.severity,
      tableName: context.tableName,
      itemId: context.itemId,
      timestamp: new Date(startTime).toISOString()
    })
  }

  private logSuccessfulRecovery(context: ErrorContext, attempts: number): void {
    this.errorMetrics.successfulRecoveries++
    
    console.info('DynamoDB Operation Recovered:', {
      operation: context.operation,
      attempts,
      tableName: context.tableName,
      itemId: context.itemId
    })
  }

  private getAttemptCount(context: ErrorContext): number {
    // Count recent attempts for this operation
    const recentErrors = this.errorLog.filter(
      entry => entry.context.operation === context.operation &&
               Date.now() - entry.timestamp < 60000 // Last minute
    )
    return recentErrors.length + 1
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Get error analytics and metrics
   */
  getErrorAnalytics(): {
    metrics: ErrorMetrics
    recentErrors: Array<{
      operation: string
      errorType: string
      message: string
      severity: string
      timestamp: string
      resolved: boolean
    }>
    recommendations: string[]
  } {
    const recentErrors = this.errorLog
      .slice(-50) // Last 50 errors
      .map(entry => ({
        operation: entry.context.operation,
        errorType: entry.error.name || 'UnknownError',
        message: entry.userFriendlyError.message,
        severity: entry.userFriendlyError.severity,
        timestamp: new Date(entry.timestamp).toISOString(),
        resolved: entry.resolved
      }))

    const recommendations: string[] = []
    
    // Generate recommendations based on error patterns
    const throttlingErrors = this.errorMetrics.errorsByType['ThrottlingException'] || 0
    const timeoutErrors = (this.errorMetrics.errorsByType['TimeoutError'] || 0) + 
                         (this.errorMetrics.errorsByType['NetworkingError'] || 0)
    const validationErrors = this.errorMetrics.errorsByType['ValidationException'] || 0

    if (throttlingErrors > 10) {
      recommendations.push('High number of throttling errors detected. Consider implementing more aggressive caching or reducing request frequency.')
    }

    if (timeoutErrors > 5) {
      recommendations.push('Network timeout errors detected. Consider implementing connection pooling or increasing timeout values.')
    }

    if (validationErrors > 5) {
      recommendations.push('Multiple validation errors detected. Consider improving input validation on the client side.')
    }

    if (this.errorMetrics.successfulRecoveries / Math.max(this.errorMetrics.errorCount, 1) < 0.5) {
      recommendations.push('Low recovery rate detected. Consider reviewing retry strategies and fallback mechanisms.')
    }

    return {
      metrics: { ...this.errorMetrics },
      recentErrors,
      recommendations
    }
  }

  /**
   * Clear error logs and reset metrics
   */
  clearErrorLogs(): void {
    this.errorLog = []
    this.errorMetrics = {
      errorCount: 0,
      errorsByType: {},
      errorsByOperation: {},
      lastError: new Date(),
      averageRecoveryTime: 0,
      successfulRecoveries: 0
    }
  }
}

/**
 * Custom error class for user-friendly DynamoDB errors
 */
export class DynamoDBUserError extends Error {
  public readonly code: string
  public readonly severity: 'low' | 'medium' | 'high' | 'critical'
  public readonly originalError: Error
  public readonly userAction?: string
  public readonly technicalDetails?: string
  public readonly recoverable: boolean

  constructor(
    message: string,
    code: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    originalError: Error,
    userAction?: string,
    technicalDetails?: string,
    recoverable: boolean = true
  ) {
    super(message)
    this.name = 'DynamoDBUserError'
    this.code = code
    this.severity = severity
    this.originalError = originalError
    this.userAction = userAction
    this.technicalDetails = technicalDetails
    this.recoverable = recoverable
  }
}

// Export singleton instance
export const dynamoDBErrorHandler = new DynamoDBErrorHandler()
export default dynamoDBErrorHandler