/**
 * Connection Retry Manager with Exponential Backoff
 * Implements intelligent retry logic for database connection failures
 * Requirements: 1.2, 1.4, 4.4, 5.3
 */

export interface RetryConfig {
  maxRetries: number
  baseDelayMs: number
  maxDelayMs: number
  backoffMultiplier: number
  jitterEnabled: boolean
  retryableErrors: string[]
}

export interface RetryAttempt {
  attemptNumber: number
  delay: number
  error: Error
  timestamp: Date
  executionTime: number
}

export interface RetryResult<T> {
  success: boolean
  result?: T
  error?: Error
  attempts: RetryAttempt[]
  totalExecutionTime: number
  finalAttemptNumber: number
}

export class ConnectionRetryError extends Error {
  public readonly attempts: RetryAttempt[]
  public readonly totalExecutionTime: number
  public readonly maxRetries: number

  constructor(
    message: string,
    attempts: RetryAttempt[],
    totalExecutionTime: number,
    maxRetries: number
  ) {
    super(message)
    this.name = 'ConnectionRetryError'
    this.attempts = attempts
    this.totalExecutionTime = totalExecutionTime
    this.maxRetries = maxRetries
  }
}

/**
 * Connection Retry Manager
 * Handles retry logic with exponential backoff and jitter for Lambda environments
 */
export class ConnectionRetryManager {
  private readonly config: RetryConfig
  private attempts: RetryAttempt[] = []

  constructor(config: Partial<RetryConfig> = {}) {
    // Default configuration optimized for Lambda (3 attempts max, fast backoff)
    this.config = {
      maxRetries: 3,
      baseDelayMs: 100, // Start with 100ms
      maxDelayMs: 1000, // Cap at 1 second to avoid Lambda timeout
      backoffMultiplier: 2, // Double each time: 100ms, 200ms, 400ms
      jitterEnabled: true, // Add randomness to prevent thundering herd
      retryableErrors: [
        'DynamoDBServiceException',
        'ProvisionedThroughputExceededException',
        'ThrottlingException',
        'ServiceUnavailableException',
        'ConnectionTimeoutError',
        'ECONNREFUSED',
        'ENOTFOUND',
        'ETIMEDOUT',
        'ECONNRESET',
      ],
      ...config,
    }
  }

  /**
   * Execute operation with retry logic and exponential backoff
   * @param operation The async operation to retry
   * @param operationName Name for logging purposes
   * @returns Promise that resolves with result or rejects after max retries
   */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    operationName: string = 'database-operation'
  ): Promise<T> {
    const startTime = Date.now()
    this.attempts = []

    console.log(
      `🔄 Starting retry operation: ${operationName} (max ${this.config.maxRetries} attempts)`
    )

    for (
      let attemptNumber = 1;
      attemptNumber <= this.config.maxRetries;
      attemptNumber++
    ) {
      const attemptStartTime = Date.now()

      try {
        console.log(
          `📡 Attempt ${attemptNumber}/${this.config.maxRetries}: ${operationName}`
        )

        const result = await operation()

        const executionTime = Date.now() - attemptStartTime
        const totalTime = Date.now() - startTime

        console.log(
          `✅ Operation succeeded on attempt ${attemptNumber}/${this.config.maxRetries}`,
          {
            operationName,
            attemptNumber,
            executionTime: `${executionTime}ms`,
            totalTime: `${totalTime}ms`,
            previousAttempts: this.attempts.length,
          }
        )

        return result
      } catch (error) {
        const executionTime = Date.now() - attemptStartTime
        const attempt: RetryAttempt = {
          attemptNumber,
          delay: 0, // Will be set below if retrying
          error: error as Error,
          timestamp: new Date(),
          executionTime,
        }

        this.attempts.push(attempt)

        // Log detailed error information for each attempt (suppress in test environment)
        if (process.env.NODE_ENV !== 'test') {
          console.error(
            `❌ Attempt ${attemptNumber}/${this.config.maxRetries} failed: ${operationName}`,
            {
              error: (error as Error).message,
              errorType: (error as Error).constructor.name,
              attemptNumber,
              executionTime: `${executionTime}ms`,
              isRetryable: this.isRetryableError(error as Error),
              remainingAttempts: this.config.maxRetries - attemptNumber,
            }
          )
        }

        // Check if this is the last attempt
        if (attemptNumber === this.config.maxRetries) {
          const totalExecutionTime = Date.now() - startTime

          if (process.env.NODE_ENV !== 'test') {
            console.error(
              `🚨 All retry attempts exhausted for ${operationName}`,
              {
                totalAttempts: this.config.maxRetries,
                totalExecutionTime: `${totalExecutionTime}ms`,
                finalError: (error as Error).message,
                allAttempts: this.attempts.map(a => ({
                  attempt: a.attemptNumber,
                  error: a.error.message,
                  executionTime: `${a.executionTime}ms`,
                  delay: `${a.delay}ms`,
                })),
              }
            )
          }

          throw new ConnectionRetryError(
            `Connection failed after ${this.config.maxRetries} attempts: ${(error as Error).message}`,
            this.attempts,
            totalExecutionTime,
            this.config.maxRetries
          )
        }

        // Check if error is retryable
        if (!this.isRetryableError(error as Error)) {
          if (process.env.NODE_ENV !== 'test') {
            console.error(
              `🚫 Non-retryable error encountered: ${operationName}`,
              {
                error: (error as Error).message,
                errorType: (error as Error).constructor.name,
                attemptNumber,
              }
            )
          }

          throw error // Don't retry non-retryable errors
        }

        // Calculate delay for next attempt
        const delay = this.calculateDelay(attemptNumber)
        attempt.delay = delay

        console.log(
          `⏳ Retrying ${operationName} in ${delay}ms (attempt ${attemptNumber + 1}/${this.config.maxRetries})`,
          {
            baseDelay: this.config.baseDelayMs,
            calculatedDelay: delay,
            jitterEnabled: this.config.jitterEnabled,
            backoffMultiplier: this.config.backoffMultiplier,
          }
        )

        // Wait before next attempt
        await this.sleep(delay)
      }
    }

    // This should never be reached, but TypeScript requires it
    throw new Error('Unexpected end of retry loop')
  }

  /**
   * Check if an error is retryable based on configuration
   * @param error The error to check
   * @returns true if the error should be retried
   */
  private isRetryableError(error: Error): boolean {
    const errorMessage = error.message.toLowerCase()
    const errorName = error.constructor.name

    // Check against configured retryable errors
    return this.config.retryableErrors.some(
      retryableError =>
        errorName.includes(retryableError) ||
        errorMessage.includes(retryableError.toLowerCase())
    )
  }

  /**
   * Calculate delay for next retry attempt with exponential backoff and jitter
   * @param attemptNumber Current attempt number (1-based)
   * @returns Delay in milliseconds
   */
  private calculateDelay(attemptNumber: number): number {
    // Calculate exponential backoff: baseDelay * (multiplier ^ (attempt - 1))
    // For attempt 1: 100ms * (2 ^ 0) = 100ms
    // For attempt 2: 100ms * (2 ^ 1) = 200ms
    // For attempt 3: 100ms * (2 ^ 2) = 400ms
    const exponentialDelay =
      this.config.baseDelayMs *
      Math.pow(this.config.backoffMultiplier, attemptNumber - 1)

    // Cap the delay at maxDelayMs
    const cappedDelay = Math.min(exponentialDelay, this.config.maxDelayMs)

    // Add jitter to prevent thundering herd problem
    if (this.config.jitterEnabled) {
      // Apply jitter: 50% to 100% of calculated delay
      // This prevents multiple Lambda instances from retrying at exactly the same time
      const jitterFactor = 0.5 + Math.random() * 0.5 // Random between 0.5 and 1.0
      return Math.floor(cappedDelay * jitterFactor)
    }

    return cappedDelay
  }

  /**
   * Sleep for specified milliseconds
   * @param ms Milliseconds to sleep
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Get retry statistics for monitoring
   * @returns Current retry statistics
   */
  getRetryStats(): {
    config: RetryConfig
    attempts: RetryAttempt[]
    totalAttempts: number
    totalExecutionTime: number
    averageAttemptTime: number
    errorTypes: Record<string, number>
  } {
    const totalExecutionTime = this.attempts.reduce(
      (sum, attempt) => sum + attempt.executionTime,
      0
    )
    const averageAttemptTime =
      this.attempts.length > 0 ? totalExecutionTime / this.attempts.length : 0

    // Count error types
    const errorTypes: Record<string, number> = {}
    this.attempts.forEach(attempt => {
      const errorType = attempt.error.constructor.name
      errorTypes[errorType] = (errorTypes[errorType] || 0) + 1
    })

    return {
      config: { ...this.config },
      attempts: [...this.attempts],
      totalAttempts: this.attempts.length,
      totalExecutionTime,
      averageAttemptTime: Math.round(averageAttemptTime),
      errorTypes,
    }
  }

  /**
   * Reset retry state for new operation
   */
  reset(): void {
    this.attempts = []
  }
}

/**
 * Default retry manager instance with Lambda-optimized settings
 */
export const defaultRetryManager = new ConnectionRetryManager({
  maxRetries: 3,
  baseDelayMs: 100,
  maxDelayMs: 1000,
  backoffMultiplier: 2,
  jitterEnabled: true,
})

/**
 * Utility function for quick retry operations
 * @param operation The operation to retry
 * @param operationName Name for logging
 * @param config Optional retry configuration
 * @returns Promise that resolves with result or rejects after retries
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  operationName: string = 'operation',
  config?: Partial<RetryConfig>
): Promise<T> {
  const retryManager = config
    ? new ConnectionRetryManager(config)
    : defaultRetryManager
  return retryManager.executeWithRetry(operation, operationName)
}

/**
 * Create a retry manager with custom configuration
 * @param config Retry configuration
 * @returns New retry manager instance
 */
export function createRetryManager(
  config: Partial<RetryConfig>
): ConnectionRetryManager {
  return new ConnectionRetryManager(config)
}
