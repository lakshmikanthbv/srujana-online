import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3'
import config from '../config'
import { checkDynamoDBHealth, getDynamoDBStatus } from '../services/DynamoDBService'

export interface HealthCheckResult {
  status: 'healthy' | 'unhealthy' | 'degraded' | 'unknown'
  timestamp: string
  responseTime: number
  error?: string
  details?: any
}

export interface SystemHealthStatus {
  overall: 'healthy' | 'unhealthy' | 'degraded' | 'unknown'
  timestamp: string
  environment: string
  version: string
  uptime: number
  services: {
    database: HealthCheckResult
    aws: HealthCheckResult
    memory: HealthCheckResult
    environment: HealthCheckResult
  }
  summary: {
    healthy: number
    unhealthy: number
    degraded: number
    total: number
  }
}

export class HealthMonitor {
  private static instance: HealthMonitor
  private lastHealthCheck: SystemHealthStatus | null = null
  private healthCheckInterval: NodeJS.Timeout | null = null

  private constructor() {}

  public static getInstance(): HealthMonitor {
    if (!HealthMonitor.instance) {
      HealthMonitor.instance = new HealthMonitor()
    }
    return HealthMonitor.instance
  }

  /**
   * Perform comprehensive health check of all system components
   */
  public async performHealthCheck(): Promise<SystemHealthStatus> {
    const healthStatus: SystemHealthStatus = {
      overall: 'unknown',
      timestamp: new Date().toISOString(),
      environment: config.NODE_ENV || 'unknown',
      version: process.env.npm_package_version || '1.0.0',
      uptime: process.uptime(),
      services: {
        database: await this.checkDatabaseHealth(),
        aws: await this.checkAWSHealth(),
        memory: await this.checkMemoryHealth(),
        environment: await this.checkEnvironmentHealth(),
      },
      summary: {
        healthy: 0,
        unhealthy: 0,
        degraded: 0,
        total: 4,
      },
    }

    // Calculate summary
    const services = Object.values(healthStatus.services)
    healthStatus.summary.healthy = services.filter(
      s => s.status === 'healthy'
    ).length
    healthStatus.summary.unhealthy = services.filter(
      s => s.status === 'unhealthy'
    ).length
    healthStatus.summary.degraded = services.filter(
      s => s.status === 'degraded'
    ).length

    // Determine overall health
    if (healthStatus.summary.unhealthy > 0) {
      healthStatus.overall = 'unhealthy'
    } else if (healthStatus.summary.degraded > 0) {
      healthStatus.overall = 'degraded'
    } else {
      healthStatus.overall = 'healthy'
    }

    this.lastHealthCheck = healthStatus
    return healthStatus
  }

  /**
   * Check database connectivity and performance
   */
  private async checkDatabaseHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now()

    try {
      const isHealthy = await checkDynamoDBHealth()
      const dbStatus = getDynamoDBStatus()
      const responseTime = Date.now() - startTime

      return {
        status: isHealthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        responseTime,
        details: {
          isConnected: dbStatus.isConnected,
          region: dbStatus.region,
          metrics: dbStatus.metrics,
        },
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        responseTime: Date.now() - startTime,
        error:
          error instanceof Error
            ? error.message
            : 'Database health check failed',
      }
    }
  }

  // Parameter Store health check removed for simplified deployment

  /**
   * Check AWS services health (S3, Lambda environment)
   */
  private async checkAWSHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now()

    try {
      const awsDetails = {
        s3: {
          status: 'unknown',
          bucket: config.AWS.S3_BUCKET_NAME,
          region: config.AWS.REGION,
          hasCredentials: !!(
            config.AWS.ACCESS_KEY_ID && config.AWS.SECRET_ACCESS_KEY
          ),
        },
        lambda: {
          environment: process.env.AWS_LAMBDA_FUNCTION_NAME
            ? 'lambda'
            : 'local',
          functionName: process.env.AWS_LAMBDA_FUNCTION_NAME || 'N/A',
          memorySize: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || 'N/A',
        },
      }

      // Test S3 connectivity if configured
      if (config.AWS.S3_BUCKET_NAME) {
        try {
          const s3Client = new S3Client({
            region: config.AWS.REGION,
            credentials:
              config.AWS.ACCESS_KEY_ID && config.AWS.SECRET_ACCESS_KEY
                ? {
                    accessKeyId: config.AWS.ACCESS_KEY_ID,
                    secretAccessKey: config.AWS.SECRET_ACCESS_KEY,
                  }
                : undefined,
          })

          await s3Client.send(
            new HeadBucketCommand({ Bucket: config.AWS.S3_BUCKET_NAME })
          )
          awsDetails.s3.status = 'healthy'
        } catch (error) {
          awsDetails.s3.status = 'unhealthy'
          throw error
        }
      } else {
        awsDetails.s3.status = 'not_configured'
      }

      const responseTime = Date.now() - startTime
      const isHealthy =
        awsDetails.s3.status === 'healthy' ||
        awsDetails.s3.status === 'not_configured'

      return {
        status: isHealthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        responseTime,
        details: awsDetails,
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        responseTime: Date.now() - startTime,
        error:
          error instanceof Error ? error.message : 'AWS health check failed',
      }
    }
  }

  /**
   * Check memory usage and system resources
   */
  private async checkMemoryHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now()

    try {
      const memUsage = process.memoryUsage()
      const totalMemory = memUsage.heapTotal
      const usedMemory = memUsage.heapUsed
      const memoryUsageRatio = usedMemory / totalMemory

      const details = {
        usage: memUsage,
        usageRatio: memoryUsageRatio,
        threshold: 0.8,
        isHighUsage: memoryUsageRatio >= 0.8,
      }

      let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy'
      let error: string | undefined

      if (memoryUsageRatio >= 0.9) {
        status = 'unhealthy'
        error = `Critical memory usage: ${(memoryUsageRatio * 100).toFixed(1)}%`
      } else if (memoryUsageRatio >= 0.8) {
        status = 'degraded'
        error = `High memory usage: ${(memoryUsageRatio * 100).toFixed(1)}%`
      }

      return {
        status,
        timestamp: new Date().toISOString(),
        responseTime: Date.now() - startTime,
        error,
        details,
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        responseTime: Date.now() - startTime,
        error:
          error instanceof Error ? error.message : 'Memory health check failed',
      }
    }
  }

  /**
   * Check environment configuration
   */
  private async checkEnvironmentHealth(): Promise<HealthCheckResult> {
    const startTime = Date.now()

    try {
      const requiredVars = ['JWT_SECRET', 'NODE_ENV', 'DYNAMODB_TABLE_PREFIX']

      const optionalVars = [
        'AWS_ACCESS_KEY_ID',
        'AWS_SECRET_ACCESS_KEY',
        'S3_BUCKET_NAME',
        'AWS_REGION',
      ]

      const missingRequired = requiredVars.filter(
        varName => !process.env[varName]
      )
      const missingOptional = optionalVars.filter(
        varName => !process.env[varName]
      )

      const details = {
        required: {
          total: requiredVars.length,
          configured: requiredVars.length - missingRequired.length,
          missing: missingRequired,
        },
        optional: {
          total: optionalVars.length,
          configured: optionalVars.length - missingOptional.length,
          missing: missingOptional,
        },
      }

      let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy'
      let error: string | undefined

      if (missingRequired.length > 0) {
        status = 'unhealthy'
        error = `Missing required environment variables: ${missingRequired.join(', ')}`
      } else if (missingOptional.length > 0) {
        status = 'degraded'
        error = `Missing optional environment variables: ${missingOptional.join(', ')}`
      }

      return {
        status,
        timestamp: new Date().toISOString(),
        responseTime: Date.now() - startTime,
        error,
        details,
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        responseTime: Date.now() - startTime,
        error:
          error instanceof Error
            ? error.message
            : 'Environment health check failed',
      }
    }
  }

  /**
   * Get the last health check result without performing a new check
   */
  public getLastHealthCheck(): SystemHealthStatus | null {
    return this.lastHealthCheck
  }

  /**
   * Start continuous health monitoring
   */
  public startContinuousMonitoring(intervalMs: number = 60000): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval)
    }

    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.performHealthCheck()
        console.log(`🏥 Health check completed at ${new Date().toISOString()}`)
      } catch (error) {
        console.error('❌ Health check failed:', error)
      }
    }, intervalMs)

    console.log(
      `🏥 Started continuous health monitoring (interval: ${intervalMs}ms)`
    )
  }

  /**
   * Stop continuous health monitoring
   */
  public stopContinuousMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval)
      this.healthCheckInterval = null
      console.log('🏥 Stopped continuous health monitoring')
    }
  }

  /**
   * Check if system is ready to serve traffic
   */
  public async isSystemReady(): Promise<boolean> {
    try {
      const { checkDynamoDBHealth } = await import('../services/DynamoDBService')
      const dbHealthy = await checkDynamoDBHealth()
      const hasRequiredEnvVars = !!(
        process.env.JWT_SECRET && process.env.DYNAMODB_TABLE_PREFIX
      )
      return dbHealthy && hasRequiredEnvVars
    } catch (error) {
      return false
    }
  }

  /**
   * Check if system is alive (basic liveness check)
   */
  public isSystemAlive(): boolean {
    return true // If this method is called, the process is alive
  }
}

// Export singleton instance
export const healthMonitor = HealthMonitor.getInstance()

// Export utility functions
export const performHealthCheck = () => healthMonitor.performHealthCheck()
export const getLastHealthCheck = () => healthMonitor.getLastHealthCheck()
export const startHealthMonitoring = (intervalMs?: number) =>
  healthMonitor.startContinuousMonitoring(intervalMs)
export const stopHealthMonitoring = () =>
  healthMonitor.stopContinuousMonitoring()
export const isSystemReady = () => healthMonitor.isSystemReady()
export const isSystemAlive = () => healthMonitor.isSystemAlive()
