/**
 * Connection Timeout Wrapper
 * Implements 5-second total timeout enforcement for all database connection operations
 * Requirements: 1.1, 1.5, 4.1, 4.2, 4.3, 4.4
 */

export interface TimeoutConfig {
  totalTimeoutMs: number
  operationName: string
  enableCleanup: boolean
}

export interface TimeoutResult<T> {
  result: T
  executionTime: number
  timedOut: boolean
}

export class ConnectionTimeoutError extends Error {
  public readonly operationName: string
  public readonly timeoutMs: number
  public readonly executionTime: number

  constructor(operationName: string, timeoutMs: number, executionTime: number) {
    super(
      `Connection operation '${operationName}' timed out after ${timeoutMs}ms (executed for ${executionTime}ms)`
    )
    this.name = 'ConnectionTimeoutError'
    this.operationName = operationName
    this.timeoutMs = timeoutMs
    this.executionTime = executionTime
  }
}

/**
 * Connection Timeout Manager
 * Enforces absolute timeout limits on connection operations with proper cleanup
 */
export class ConnectionTimeoutManager {
  private timeoutId: NodeJS.Timeout | null = null
  private isAborted: boolean = false
  private startTime: number = 0
  private cleanupHandlers: Array<() => void> = []

  /**
   * Wrap any connection operation with absolute timeout enforcement
   * @param operation The async operation to execute
   * @param config Timeout configuration
   * @returns Promise that resolves with result or rejects with timeout error
   */
  async withTimeout<T>(
    operation: () => Promise<T>,
    config: TimeoutConfig
  ): Promise<T> {
    this.reset()
    this.startTime = Date.now()

    return new Promise<T>((resolve, reject) => {
      // Set absolute timeout
      this.timeoutId = setTimeout(() => {
        const executionTime = Date.now() - this.startTime
        this.isAborted = true

        // Log timeout for monitoring
        console.error(
          `⏰ Connection timeout: ${config.operationName} exceeded ${config.totalTimeoutMs}ms limit`,
          {
            operationName: config.operationName,
            timeoutMs: config.totalTimeoutMs,
            executionTime,
            timestamp: new Date().toISOString(),
          }
        )

        // Execute cleanup handlers
        this.executeCleanup()

        reject(
          new ConnectionTimeoutError(
            config.operationName,
            config.totalTimeoutMs,
            executionTime
          )
        )
      }, config.totalTimeoutMs)

      // Execute the operation
      operation()
        .then(result => {
          if (!this.isAborted) {
            const executionTime = Date.now() - this.startTime
            this.clearTimeout()

            // Log successful operation
            console.log(
              `✅ Connection operation completed: ${config.operationName} in ${executionTime}ms`
            )

            resolve(result)
          }
        })
        .catch(error => {
          if (!this.isAborted) {
            const executionTime = Date.now() - this.startTime
            this.clearTimeout()

            // Log operation error
            console.error(
              `❌ Connection operation failed: ${config.operationName} after ${executionTime}ms`,
              {
                error: error.message,
                operationName: config.operationName,
                executionTime,
              }
            )

            reject(error)
          }
        })
    })
  }

  /**
   * Add cleanup handler to be executed on timeout
   * @param handler Cleanup function to execute
   */
  addCleanupHandler(handler: () => void): void {
    this.cleanupHandlers.push(handler)
  }

  /**
   * Check if operation was aborted due to timeout
   */
  isOperationAborted(): boolean {
    return this.isAborted
  }

  /**
   * Get current execution time
   */
  getExecutionTime(): number {
    return this.startTime > 0 ? Date.now() - this.startTime : 0
  }

  /**
   * Clear timeout and reset state
   */
  private clearTimeout(): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId)
      this.timeoutId = null
    }
  }

  /**
   * Execute all cleanup handlers
   */
  private executeCleanup(): void {
    this.cleanupHandlers.forEach(handler => {
      try {
        handler()
      } catch (error) {
        console.error('❌ Error executing cleanup handler:', error)
      }
    })
  }

  /**
   * Reset manager state
   */
  private reset(): void {
    this.clearTimeout()
    this.isAborted = false
    this.startTime = 0
    this.cleanupHandlers = []
  }
}

/**
 * Global timeout wrapper for database connections
 * Enforces 5-second absolute timeout on all connection operations
 */
export class DatabaseConnectionTimeoutWrapper {
  private static readonly DEFAULT_TIMEOUT_MS = 5000 // 5 seconds
  private timeoutManager: ConnectionTimeoutManager

  constructor() {
    this.timeoutManager = new ConnectionTimeoutManager()
  }

  /**
   * Wrap database connection with 5-second timeout
   * @param connectionOperation The database connection function
   * @param operationName Name for logging and error reporting
   * @returns Promise that resolves with connection or rejects with timeout
   */
  async wrapConnection<T>(
    connectionOperation: () => Promise<T>,
    operationName: string = 'database-connection'
  ): Promise<T> {
    const config: TimeoutConfig = {
      totalTimeoutMs: DatabaseConnectionTimeoutWrapper.DEFAULT_TIMEOUT_MS,
      operationName,
      enableCleanup: true,
    }

    // Add connection-specific cleanup handlers
    this.addConnectionCleanupHandlers()

    try {
      return await this.timeoutManager.withTimeout(connectionOperation, config)
    } catch (error) {
      // Handle timeout-specific errors
      if (error instanceof ConnectionTimeoutError) {
        // Emit metrics for monitoring
        this.emitTimeoutMetrics(error)

        // Return user-friendly error message
        throw new Error(
          `Database connection failed: Operation timed out after ${error.timeoutMs}ms. ` +
            'Please check your network connection and try again.'
        )
      }

      throw error
    }
  }

  /**
   * Wrap connection with custom timeout
   * @param connectionOperation The database connection function
   * @param timeoutMs Custom timeout in milliseconds
   * @param operationName Name for logging and error reporting
   * @returns Promise that resolves with connection or rejects with timeout
   */
  async wrapConnectionWithTimeout<T>(
    connectionOperation: () => Promise<T>,
    timeoutMs: number,
    operationName: string = 'database-connection'
  ): Promise<T> {
    const config: TimeoutConfig = {
      totalTimeoutMs: timeoutMs,
      operationName,
      enableCleanup: true,
    }

    this.addConnectionCleanupHandlers()

    return await this.timeoutManager.withTimeout(connectionOperation, config)
  }

  /**
   * Add connection-specific cleanup handlers
   */
  private addConnectionCleanupHandlers(): void {
    // Cleanup handler for hanging connections
    this.timeoutManager.addCleanupHandler(() => {
      console.log('🧹 Executing connection timeout cleanup...')

      // Force close any hanging connections
      try {
        // Note: DynamoDB connections are managed by AWS SDK
        console.log('🔌 Attempting to abort hanging connection...')
      } catch (error) {
        console.error('❌ Error during connection cleanup:', error)
      }
    })

    // Cleanup handler for timeout metrics
    this.timeoutManager.addCleanupHandler(() => {
      console.log('📊 Recording timeout metrics...')
    })
  }

  /**
   * Emit timeout metrics for monitoring
   */
  private emitTimeoutMetrics(error: ConnectionTimeoutError): void {
    const metrics = {
      operationName: error.operationName,
      timeoutMs: error.timeoutMs,
      executionTime: error.executionTime,
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'unknown',
    }

    console.error('📊 Connection timeout metrics:', metrics)

    // In production, this would emit to CloudWatch or other monitoring service
    if (process.env.NODE_ENV === 'production') {
      // TODO: Emit to CloudWatch metrics
      console.log('📈 Would emit timeout metrics to CloudWatch:', metrics)
    }
  }

  /**
   * Get timeout manager for advanced usage
   */
  getTimeoutManager(): ConnectionTimeoutManager {
    return this.timeoutManager
  }
}

/**
 * Utility function to create timeout wrapper with Promise.race
 * This is the core implementation that enforces absolute timeout
 */
export function createTimeoutPromise<T>(
  operation: Promise<T>,
  timeoutMs: number,
  operationName: string
): Promise<T> {
  const startTime = Date.now()

  const timeoutPromise = new Promise<never>((_, reject) => {
    const timeoutId = setTimeout(() => {
      const executionTime = Date.now() - startTime
      reject(
        new ConnectionTimeoutError(operationName, timeoutMs, executionTime)
      )
    }, timeoutMs)

    // Cleanup timeout if operation completes first
    operation.finally(() => {
      clearTimeout(timeoutId)
    })
  })

  // Race between operation and timeout
  return Promise.race([operation, timeoutPromise])
}

/**
 * Simple timeout wrapper function for quick usage
 * @param operation Async operation to wrap
 * @param timeoutMs Timeout in milliseconds (default: 5000)
 * @param operationName Name for error reporting
 * @returns Promise that resolves or rejects with timeout
 */
export async function withConnectionTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number = 5000,
  operationName: string = 'connection-operation'
): Promise<T> {
  const wrapper = new DatabaseConnectionTimeoutWrapper()
  return wrapper.wrapConnectionWithTimeout(operation, timeoutMs, operationName)
}

// Export singleton instance for global usage
export const connectionTimeoutWrapper = new DatabaseConnectionTimeoutWrapper()
