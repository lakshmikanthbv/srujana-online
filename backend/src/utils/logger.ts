/**
 * Structured logging utility for CloudWatch integration
 * Provides consistent logging format and CloudWatch log group management
 */

import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  CreateLogStreamCommand,
  DescribeLogGroupsCommand,
  PutLogEventsCommand,
  PutRetentionPolicyCommand,
} from '@aws-sdk/client-cloudwatch-logs'

export enum LogLevel {
  ERROR = 'ERROR',
  WARN = 'WARN',
  INFO = 'INFO',
  DEBUG = 'DEBUG',
}

interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  requestId?: string
  userId?: string
  endpoint?: string
  method?: string
  statusCode?: number
  duration?: number
  error?: {
    name: string
    message: string
    stack?: string
  }
  metadata?: Record<string, any>
  environment: string
  functionName?: string
  functionVersion?: string
  memoryUsed?: number
  coldStart?: boolean
}

interface CloudWatchConfig {
  logGroupName: string
  logStreamName: string
  region: string
  retentionDays: number
  enabled: boolean
}

class Logger {
  private static instance: Logger
  private cloudWatchClient: CloudWatchLogsClient | null = null
  private config: CloudWatchConfig
  private logBuffer: LogEntry[] = []
  private sequenceToken: string | undefined
  private isInitialized = false

  private constructor() {
    const environment = process.env.NODE_ENV || 'development'
    const functionName =
      process.env.AWS_LAMBDA_FUNCTION_NAME || 'local-development'

    this.config = {
      logGroupName: `/aws/lambda/srujana-online-${environment}`,
      logStreamName: `${new Date().toISOString().split('T')[0]}/${functionName}/${Date.now()}`,
      region: process.env.AWS_REGION || 'ap-south-1',
      retentionDays: environment === 'production' ? 30 : 14,
      enabled:
        environment !== 'development' && !!process.env.AWS_LAMBDA_FUNCTION_NAME,
    }

    if (this.config.enabled) {
      this.cloudWatchClient = new CloudWatchLogsClient({
        region: this.config.region,
      })
      this.initializeCloudWatch().catch(error => {
        console.error('Failed to initialize CloudWatch logging:', error)
      })
    }
  }

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger()
    }
    return Logger.instance
  }

  /**
   * Initialize CloudWatch log group and stream
   */
  private async initializeCloudWatch(): Promise<void> {
    if (!this.cloudWatchClient || this.isInitialized) {
      return
    }

    try {
      // Check if log group exists
      const describeCommand = new DescribeLogGroupsCommand({
        logGroupNamePrefix: this.config.logGroupName,
      })

      const response = await this.cloudWatchClient.send(describeCommand)
      const logGroupExists = response.logGroups?.some(
        group => group.logGroupName === this.config.logGroupName
      )

      // Create log group if it doesn't exist
      if (!logGroupExists) {
        const createGroupCommand = new CreateLogGroupCommand({
          logGroupName: this.config.logGroupName,
        })
        await this.cloudWatchClient.send(createGroupCommand)

        // Set retention policy
        const retentionCommand = new PutRetentionPolicyCommand({
          logGroupName: this.config.logGroupName,
          retentionInDays: this.config.retentionDays,
        })
        await this.cloudWatchClient.send(retentionCommand)
      }

      // Create log stream
      const createStreamCommand = new CreateLogStreamCommand({
        logGroupName: this.config.logGroupName,
        logStreamName: this.config.logStreamName,
      })

      await this.cloudWatchClient.send(createStreamCommand)
      this.isInitialized = true
    } catch (error) {
      console.error('CloudWatch initialization error:', error)
      // Continue without CloudWatch if initialization fails
    }
  }

  /**
   * Create a structured log entry
   */
  private createLogEntry(
    level: LogLevel,
    message: string,
    metadata?: Record<string, any>
  ): LogEntry {
    return {
      timestamp: new Date().toISOString(),
      level,
      message,
      environment: process.env.NODE_ENV || 'development',
      functionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
      functionVersion: process.env.AWS_LAMBDA_FUNCTION_VERSION,
      memoryUsed: process.memoryUsage().heapUsed / 1024 / 1024, // MB
      ...metadata,
    }
  }

  /**
   * Log an error with full context
   */
  public error(
    message: string,
    error?: Error,
    metadata?: Record<string, any>
  ): void {
    const logEntry = this.createLogEntry(LogLevel.ERROR, message, {
      ...metadata,
      error: error
        ? {
            name: error.name,
            message: error.message,
            stack: error.stack,
          }
        : undefined,
    })

    this.writeLog(logEntry)
  }

  /**
   * Log a warning
   */
  public warn(message: string, metadata?: Record<string, any>): void {
    const logEntry = this.createLogEntry(LogLevel.WARN, message, metadata)
    this.writeLog(logEntry)
  }

  /**
   * Log an info message
   */
  public info(message: string, metadata?: Record<string, any>): void {
    const logEntry = this.createLogEntry(LogLevel.INFO, message, metadata)
    this.writeLog(logEntry)
  }

  /**
   * Log a debug message (only in development)
   */
  public debug(message: string, metadata?: Record<string, any>): void {
    if (process.env.NODE_ENV === 'development') {
      const logEntry = this.createLogEntry(LogLevel.DEBUG, message, metadata)
      this.writeLog(logEntry)
    }
  }

  /**
   * Log API request/response
   */
  public logRequest(
    method: string,
    endpoint: string,
    statusCode: number,
    duration: number,
    requestId?: string,
    userId?: string,
    metadata?: Record<string, any>
  ): void {
    const level = statusCode >= 400 ? LogLevel.ERROR : LogLevel.INFO
    const message = `${method} ${endpoint} - ${statusCode} (${duration}ms)`

    const logEntry = this.createLogEntry(level, message, {
      requestId,
      userId,
      endpoint,
      method,
      statusCode,
      duration,
      ...metadata,
    })

    this.writeLog(logEntry)
  }

  /**
   * Log database operations
   */
  public logDatabaseOperation(
    operation: string,
    collection: string,
    duration: number,
    success: boolean,
    metadata?: Record<string, any>
  ): void {
    const level = success ? LogLevel.INFO : LogLevel.ERROR
    const message = `Database ${operation} on ${collection} - ${success ? 'SUCCESS' : 'FAILED'} (${duration}ms)`

    const logEntry = this.createLogEntry(level, message, {
      operation,
      collection,
      duration,
      success,
      ...metadata,
    })

    this.writeLog(logEntry)
  }

  /**
   * Log Lambda cold start
   */
  public logColdStart(
    initDuration: number,
    metadata?: Record<string, any>
  ): void {
    const logEntry = this.createLogEntry(
      LogLevel.INFO,
      `Lambda cold start completed (${initDuration}ms)`,
      {
        coldStart: true,
        initDuration,
        ...metadata,
      }
    )

    this.writeLog(logEntry)
  }

  /**
   * Log security events
   */
  public logSecurityEvent(
    event: string,
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    metadata?: Record<string, any>
  ): void {
    const level =
      severity === 'CRITICAL' || severity === 'HIGH'
        ? LogLevel.ERROR
        : LogLevel.WARN
    const message = `Security Event: ${event} (Severity: ${severity})`

    const logEntry = this.createLogEntry(level, message, {
      securityEvent: event,
      severity,
      ...metadata,
    })

    this.writeLog(logEntry)
  }

  /**
   * Write log entry to console and CloudWatch
   */
  private writeLog(logEntry: LogEntry): void {
    // Always write to console for immediate visibility
    const consoleMessage = `[${logEntry.timestamp}] ${logEntry.level}: ${logEntry.message}`

    switch (logEntry.level) {
      case LogLevel.ERROR:
        console.error(consoleMessage, logEntry.error || '')
        break
      case LogLevel.WARN:
        console.warn(consoleMessage)
        break
      case LogLevel.DEBUG:
        console.debug(consoleMessage)
        break
      default:
        console.log(consoleMessage)
    }

    // Add to buffer for CloudWatch
    if (this.config.enabled) {
      this.logBuffer.push(logEntry)

      // Flush buffer if it gets too large or on error
      if (this.logBuffer.length >= 10 || logEntry.level === LogLevel.ERROR) {
        this.flushLogs().catch(error => {
          console.error('Failed to flush logs to CloudWatch:', error)
        })
      }
    }
  }

  /**
   * Flush log buffer to CloudWatch
   */
  private async flushLogs(): Promise<void> {
    if (
      !this.cloudWatchClient ||
      !this.isInitialized ||
      this.logBuffer.length === 0
    ) {
      return
    }

    try {
      const logEvents = this.logBuffer.map(entry => ({
        timestamp: new Date(entry.timestamp).getTime(),
        message: JSON.stringify(entry),
      }))

      const command = new PutLogEventsCommand({
        logGroupName: this.config.logGroupName,
        logStreamName: this.config.logStreamName,
        logEvents,
        sequenceToken: this.sequenceToken,
      })

      const response = await this.cloudWatchClient.send(command)
      this.sequenceToken = response.nextSequenceToken

      // Clear buffer after successful flush
      this.logBuffer = []
    } catch (error) {
      console.error('Error flushing logs to CloudWatch:', error)
      // Keep logs in buffer for retry
    }
  }

  /**
   * Force flush all pending logs (useful for Lambda shutdown)
   */
  public async flush(): Promise<void> {
    if (this.logBuffer.length > 0) {
      await this.flushLogs()
    }
  }

  /**
   * Get current log configuration
   */
  public getConfig(): CloudWatchConfig {
    return { ...this.config }
  }

  /**
   * Update log level filter
   */
  public setLogLevel(level: LogLevel): void {
    // Implementation for filtering logs by level if needed
    console.log(`Log level set to: ${level}`)
  }
}

// Export singleton instance
export const logger = Logger.getInstance()

// Export convenience functions
export const logError = (
  message: string,
  error?: Error,
  metadata?: Record<string, any>
) => logger.error(message, error, metadata)

export const logWarn = (message: string, metadata?: Record<string, any>) =>
  logger.warn(message, metadata)

export const logInfo = (message: string, metadata?: Record<string, any>) =>
  logger.info(message, metadata)

export const logDebug = (message: string, metadata?: Record<string, any>) =>
  logger.debug(message, metadata)

export const logRequest = (
  method: string,
  endpoint: string,
  statusCode: number,
  duration: number,
  requestId?: string,
  userId?: string,
  metadata?: Record<string, any>
) =>
  logger.logRequest(
    method,
    endpoint,
    statusCode,
    duration,
    requestId,
    userId,
    metadata
  )

export const logDatabaseOperation = (
  operation: string,
  collection: string,
  duration: number,
  success: boolean,
  metadata?: Record<string, any>
) =>
  logger.logDatabaseOperation(
    operation,
    collection,
    duration,
    success,
    metadata
  )

export const logColdStart = (
  initDuration: number,
  metadata?: Record<string, any>
) => logger.logColdStart(initDuration, metadata)

export const logSecurityEvent = (
  event: string,
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  metadata?: Record<string, any>
) => logger.logSecurityEvent(event, severity, metadata)

export default logger
