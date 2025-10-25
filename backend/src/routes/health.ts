import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3'
import { Request, Response, Router } from 'express'
import config from '../config'
import { healthMonitor } from '../utils/healthMonitor'
import {
    checkDynamoDBHealth,
    getDynamoDBStatus,
    getLambdaConnectionStats,
    monitorConnectionPerformance,
} from '../utils/lambdaConnection'

const router = Router()

/**
 * Health check endpoint
 * GET /api/health
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const healthCheck = {
      status: 'OK',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: config.NODE_ENV,
      version: process.env.npm_package_version || '1.0.0',
      services: {
        database: 'unknown',
        aws: 'unknown',
      },
    }

    // Check database connectivity
    try {
      const isHealthy = await checkDynamoDBHealth()
      healthCheck.services.database = isHealthy ? 'connected' : 'disconnected'
    } catch (error) {
      healthCheck.services.database = 'error'
    }

    // Check AWS S3 connectivity (basic check)
    try {
      if (
        config.AWS.ACCESS_KEY_ID &&
        config.AWS.SECRET_ACCESS_KEY &&
        config.AWS.S3_BUCKET_NAME
      ) {
        healthCheck.services.aws = 'configured'
      } else {
        healthCheck.services.aws = 'not_configured'
      }
    } catch (error) {
      healthCheck.services.aws = 'error'
    }

    // Determine overall status
    const isHealthy = healthCheck.services.database === 'connected'

    res.status(isHealthy ? 200 : 503).json(healthCheck)
  } catch (error) {
    res.status(503).json({
      status: 'ERROR',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * Detailed health check endpoint
 * GET /api/health/detailed
 */
router.get('/detailed', async (_req: Request, res: Response) => {
  try {
    const detailedHealth = {
      status: 'OK',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: config.NODE_ENV,
      version: process.env.npm_package_version || '1.0.0',
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
      },
      services: {
        database: {
          status: 'unknown',
          type: 'DynamoDB',
          ...getDynamoDBStatus(),
        },
        aws: {
          status: 'unknown',
          region: config.AWS.REGION,
          bucket: config.AWS.S3_BUCKET_NAME,
          hasCredentials: !!(
            config.AWS.ACCESS_KEY_ID && config.AWS.SECRET_ACCESS_KEY
          ),
        },
      },
    }

    // Test database connection
    try {
      const isHealthy = await checkDynamoDBHealth()
      detailedHealth.services.database.status = isHealthy ? 'connected' : 'disconnected'
    } catch (error) {
      detailedHealth.services.database.status = 'error'
    }

    // Test AWS configuration
    if (
      config.AWS.ACCESS_KEY_ID &&
      config.AWS.SECRET_ACCESS_KEY &&
      config.AWS.S3_BUCKET_NAME
    ) {
      detailedHealth.services.aws.status = 'configured'
    } else {
      detailedHealth.services.aws.status = 'not_configured'
    }

    const isHealthy = detailedHealth.services.database.status === 'connected'

    res.status(isHealthy ? 200 : 503).json(detailedHealth)
  } catch (error) {
    res.status(503).json({
      status: 'ERROR',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * Database-specific health check endpoint
 * GET /api/health/database
 */
router.get('/database', async (_req: Request, res: Response) => {
  try {
    const dbStatus = getDynamoDBStatus()
    const isHealthy = await checkDynamoDBHealth()

    // Get Lambda-specific connection stats if available
    let lambdaStats = {}
    try {
      lambdaStats = getLambdaConnectionStats()
    } catch (error) {
      // Not running in Lambda environment
      lambdaStats = { error: 'Not running in Lambda environment' }
    }

    const databaseHealth = {
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      connection: {
        isConnected: dbStatus.isConnected,
        region: dbStatus.region,
        status: dbStatus.isConnected ? 'connected' : 'disconnected',
      },
      metrics: dbStatus.metrics || {},
      lambda: lambdaStats,
      dynamodb: {
        region: config.AWS.REGION,
        tablePrefix: config.DYNAMODB_TABLE_PREFIX || 'dev',
      },
    }

    // Monitor performance if in Lambda
    try {
      monitorConnectionPerformance()
    } catch (error) {
      // Not in Lambda environment, skip monitoring
    }

    res.status(isHealthy ? 200 : 503).json(databaseHealth)
  } catch (error) {
    res.status(503).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * Performance metrics endpoint
 * GET /api/health/performance
 */
router.get('/performance', async (_req: Request, res: Response) => {
  try {
    const performanceMetrics = {
      timestamp: new Date().toISOString(),
      system: {
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        nodeVersion: process.version,
        platform: process.platform,
      },
      database: getDynamoDBStatus(),
      lambda: {},
    }

    // Add Lambda-specific metrics if available
    try {
      performanceMetrics.lambda = getLambdaConnectionStats()
    } catch (error) {
      performanceMetrics.lambda = { available: false }
    }

    res.json(performanceMetrics)
  } catch (error) {
    res.status(500).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * Connection test endpoint (forces a new connection test)
 * POST /api/health/test-connection
 */
router.post('/test-connection', async (_req: Request, res: Response) => {
  try {
    const startTime = Date.now()

    // Force a health check
    const isHealthy = await checkDynamoDBHealth()

    const connectionTime = Date.now() - startTime

    const testResult = {
      status: isHealthy ? 'success' : 'failed',
      timestamp: new Date().toISOString(),
      connectionTime: `${connectionTime}ms`,
      details: getDynamoDBStatus(),
    }

    res.status(isHealthy ? 200 : 503).json(testResult)
  } catch (error) {
    res.status(503).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * AWS Services health check endpoint
 * GET /api/health/aws
 */
router.get('/aws', async (_req: Request, res: Response) => {
  try {
    const awsHealth = {
      status: 'unknown',
      timestamp: new Date().toISOString(),
      services: {
        s3: {
          status: 'unknown',
          bucket: config.AWS.S3_BUCKET_NAME,
          region: config.AWS.REGION,
          hasCredentials: !!(
            config.AWS.ACCESS_KEY_ID && config.AWS.SECRET_ACCESS_KEY
          ),
          error: null as string | null,
        },
        lambda: {
          status: 'unknown',
          environment: process.env.AWS_LAMBDA_FUNCTION_NAME
            ? 'lambda'
            : 'local',
          functionName: process.env.AWS_LAMBDA_FUNCTION_NAME || 'N/A',
          memorySize: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || 'N/A',
          timeout: process.env.AWS_LAMBDA_FUNCTION_TIMEOUT || 'N/A',
          error: null as string | null,
        },
      },
    }

    // Test S3 connectivity
    try {
      if (config.AWS.S3_BUCKET_NAME) {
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

        const headBucketCommand = new HeadBucketCommand({
          Bucket: config.AWS.S3_BUCKET_NAME,
        })

        await s3Client.send(headBucketCommand)
        awsHealth.services.s3.status = 'healthy'
      } else {
        awsHealth.services.s3.status = 'not_configured'
        awsHealth.services.s3.error = 'S3_BUCKET_NAME not configured'
      }
    } catch (error) {
      awsHealth.services.s3.status = 'unhealthy'
      awsHealth.services.s3.error =
        error instanceof Error ? error.message : 'Unknown S3 error'
    }

    // Check Lambda environment
    if (process.env.AWS_LAMBDA_FUNCTION_NAME) {
      awsHealth.services.lambda.status = 'healthy'
    } else {
      awsHealth.services.lambda.status = 'local'
    }

    // Determine overall AWS health
    const s3Healthy =
      awsHealth.services.s3.status === 'healthy' ||
      awsHealth.services.s3.status === 'not_configured'
    const lambdaHealthy =
      awsHealth.services.lambda.status === 'healthy' ||
      awsHealth.services.lambda.status === 'local'

    awsHealth.status = s3Healthy && lambdaHealthy ? 'healthy' : 'degraded'

    res.status(awsHealth.status === 'healthy' ? 200 : 503).json(awsHealth)
  } catch (error) {
    res.status(503).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
})

/**
 * Comprehensive system health check endpoint
 * GET /api/health/comprehensive
 */
router.get('/comprehensive', async (_req: Request, res: Response) => {
  try {
    const healthStatus = await healthMonitor.performHealthCheck()
    const statusCode = healthStatus.overall === 'healthy' ? 200 : 503
    res.status(statusCode).json(healthStatus)
  } catch (error) {
    res.status(503).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      error:
        error instanceof Error
          ? error.message
          : 'Comprehensive health check failed',
    })
  }
})

/**
 * Readiness probe endpoint (for Kubernetes/container orchestration)
 * GET /api/health/ready
 */
router.get('/ready', async (_req: Request, res: Response) => {
  try {
    const ready = await healthMonitor.isSystemReady()
    const readiness = {
      status: ready ? 'ready' : 'not_ready',
      timestamp: new Date().toISOString(),
      checks: {
        database: (await checkDynamoDBHealth()) ? 'ready' : 'not_ready',
        environment: process.env.JWT_SECRET
          ? 'ready'
          : 'not_ready',
      },
    }

    res.status(readiness.status === 'ready' ? 200 : 503).json(readiness)
  } catch (error) {
    res.status(503).json({
      status: 'not_ready',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Readiness check failed',
    })
  }
})

/**
 * Liveness probe endpoint (for Kubernetes/container orchestration)
 * GET /api/health/live
 */
router.get('/live', (_req: Request, res: Response) => {
  const alive = healthMonitor.isSystemAlive()
  res.json({
    status: alive ? 'alive' : 'dead',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    pid: process.pid,
  })
})



export default router
