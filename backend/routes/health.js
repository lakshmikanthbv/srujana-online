"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const client_s3_1 = require("@aws-sdk/client-s3");
const express_1 = require("express");
const mongoose_1 = __importDefault(require("mongoose"));
const config_1 = __importDefault(require("../config"));
const database_1 = require("../config/database");
const healthMonitor_1 = require("../utils/healthMonitor");
const lambdaConnection_1 = require("../utils/lambdaConnection");
const router = (0, express_1.Router)();
router.get('/', async (_req, res) => {
    try {
        const healthCheck = {
            status: 'OK',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            environment: config_1.default.NODE_ENV,
            version: process.env.npm_package_version || '1.0.0',
            services: {
                database: 'unknown',
                aws: 'unknown',
            },
        };
        try {
            if (mongoose_1.default.connection.readyState === 1 && mongoose_1.default.connection.db) {
                await mongoose_1.default.connection.db.admin().ping();
                healthCheck.services.database = 'connected';
            }
            else {
                healthCheck.services.database = 'disconnected';
            }
        }
        catch (error) {
            healthCheck.services.database = 'error';
        }
        try {
            if (config_1.default.AWS.ACCESS_KEY_ID &&
                config_1.default.AWS.SECRET_ACCESS_KEY &&
                config_1.default.AWS.S3_BUCKET_NAME) {
                healthCheck.services.aws = 'configured';
            }
            else {
                healthCheck.services.aws = 'not_configured';
            }
        }
        catch (error) {
            healthCheck.services.aws = 'error';
        }
        const isHealthy = healthCheck.services.database === 'connected';
        res.status(isHealthy ? 200 : 503).json(healthCheck);
    }
    catch (error) {
        res.status(503).json({
            status: 'ERROR',
            timestamp: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.get('/detailed', async (_req, res) => {
    try {
        const detailedHealth = {
            status: 'OK',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            environment: config_1.default.NODE_ENV,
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
                    readyState: mongoose_1.default.connection.readyState,
                    host: mongoose_1.default.connection.host,
                    name: mongoose_1.default.connection.name,
                },
                aws: {
                    status: 'unknown',
                    region: config_1.default.AWS.REGION,
                    bucket: config_1.default.AWS.S3_BUCKET_NAME,
                    hasCredentials: !!(config_1.default.AWS.ACCESS_KEY_ID && config_1.default.AWS.SECRET_ACCESS_KEY),
                },
            },
        };
        try {
            if (mongoose_1.default.connection.readyState === 1 && mongoose_1.default.connection.db) {
                await mongoose_1.default.connection.db.admin().ping();
                detailedHealth.services.database.status = 'connected';
            }
            else {
                detailedHealth.services.database.status = 'disconnected';
            }
        }
        catch (error) {
            detailedHealth.services.database.status = 'error';
        }
        if (config_1.default.AWS.ACCESS_KEY_ID &&
            config_1.default.AWS.SECRET_ACCESS_KEY &&
            config_1.default.AWS.S3_BUCKET_NAME) {
            detailedHealth.services.aws.status = 'configured';
        }
        else {
            detailedHealth.services.aws.status = 'not_configured';
        }
        const isHealthy = detailedHealth.services.database.status === 'connected';
        res.status(isHealthy ? 200 : 503).json(detailedHealth);
    }
    catch (error) {
        res.status(503).json({
            status: 'ERROR',
            timestamp: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.get('/database', async (_req, res) => {
    try {
        const dbStatus = (0, database_1.getDatabaseStatus)();
        const isHealthy = await (0, database_1.checkDatabaseHealth)();
        let lambdaStats = {};
        try {
            lambdaStats = (0, lambdaConnection_1.getLambdaConnectionStats)();
        }
        catch (error) {
            lambdaStats = { error: 'Not running in Lambda environment' };
        }
        const databaseHealth = {
            status: isHealthy ? 'healthy' : 'unhealthy',
            timestamp: new Date().toISOString(),
            connection: {
                isConnected: dbStatus.isConnected,
                readyState: dbStatus.readyState,
                readyStateText: getReadyStateText(dbStatus.readyState),
                host: dbStatus.host,
                name: dbStatus.name,
            },
            metrics: dbStatus.metrics || {},
            lambda: lambdaStats,
            mongodb: {
                version: mongoose_1.default.version,
                connectionString: config_1.default.MONGODB_URI ? '[CONFIGURED]' : '[NOT SET]',
            },
        };
        try {
            (0, lambdaConnection_1.monitorConnectionPerformance)();
        }
        catch (error) {
        }
        res.status(isHealthy ? 200 : 503).json(databaseHealth);
    }
    catch (error) {
        res.status(503).json({
            status: 'error',
            timestamp: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.get('/performance', async (_req, res) => {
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
            database: (0, database_1.getDatabaseStatus)(),
            lambda: {},
        };
        try {
            performanceMetrics.lambda = (0, lambdaConnection_1.getLambdaConnectionStats)();
        }
        catch (error) {
            performanceMetrics.lambda = { available: false };
        }
        res.json(performanceMetrics);
    }
    catch (error) {
        res.status(500).json({
            status: 'error',
            timestamp: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.post('/test-connection', async (_req, res) => {
    try {
        const startTime = Date.now();
        const isHealthy = await (0, database_1.checkDatabaseHealth)();
        const connectionTime = Date.now() - startTime;
        const testResult = {
            status: isHealthy ? 'success' : 'failed',
            timestamp: new Date().toISOString(),
            connectionTime: `${connectionTime}ms`,
            details: (0, database_1.getDatabaseStatus)(),
        };
        res.status(isHealthy ? 200 : 503).json(testResult);
    }
    catch (error) {
        res.status(503).json({
            status: 'error',
            timestamp: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.get('/aws', async (_req, res) => {
    try {
        const awsHealth = {
            status: 'unknown',
            timestamp: new Date().toISOString(),
            services: {
                s3: {
                    status: 'unknown',
                    bucket: config_1.default.AWS.S3_BUCKET_NAME,
                    region: config_1.default.AWS.REGION,
                    hasCredentials: !!(config_1.default.AWS.ACCESS_KEY_ID && config_1.default.AWS.SECRET_ACCESS_KEY),
                    error: null,
                },
                lambda: {
                    status: 'unknown',
                    environment: process.env.AWS_LAMBDA_FUNCTION_NAME
                        ? 'lambda'
                        : 'local',
                    functionName: process.env.AWS_LAMBDA_FUNCTION_NAME || 'N/A',
                    memorySize: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || 'N/A',
                    timeout: process.env.AWS_LAMBDA_FUNCTION_TIMEOUT || 'N/A',
                    error: null,
                },
            },
        };
        try {
            if (config_1.default.AWS.S3_BUCKET_NAME) {
                const s3Client = new client_s3_1.S3Client({
                    region: config_1.default.AWS.REGION,
                    credentials: config_1.default.AWS.ACCESS_KEY_ID && config_1.default.AWS.SECRET_ACCESS_KEY
                        ? {
                            accessKeyId: config_1.default.AWS.ACCESS_KEY_ID,
                            secretAccessKey: config_1.default.AWS.SECRET_ACCESS_KEY,
                        }
                        : undefined,
                });
                const headBucketCommand = new client_s3_1.HeadBucketCommand({
                    Bucket: config_1.default.AWS.S3_BUCKET_NAME,
                });
                await s3Client.send(headBucketCommand);
                awsHealth.services.s3.status = 'healthy';
            }
            else {
                awsHealth.services.s3.status = 'not_configured';
                awsHealth.services.s3.error = 'S3_BUCKET_NAME not configured';
            }
        }
        catch (error) {
            awsHealth.services.s3.status = 'unhealthy';
            awsHealth.services.s3.error =
                error instanceof Error ? error.message : 'Unknown S3 error';
        }
        if (process.env.AWS_LAMBDA_FUNCTION_NAME) {
            awsHealth.services.lambda.status = 'healthy';
        }
        else {
            awsHealth.services.lambda.status = 'local';
        }
        const s3Healthy = awsHealth.services.s3.status === 'healthy' ||
            awsHealth.services.s3.status === 'not_configured';
        const lambdaHealthy = awsHealth.services.lambda.status === 'healthy' ||
            awsHealth.services.lambda.status === 'local';
        awsHealth.status = s3Healthy && lambdaHealthy ? 'healthy' : 'degraded';
        res.status(awsHealth.status === 'healthy' ? 200 : 503).json(awsHealth);
    }
    catch (error) {
        res.status(503).json({
            status: 'error',
            timestamp: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Unknown error',
        });
    }
});
router.get('/comprehensive', async (_req, res) => {
    try {
        const healthStatus = await healthMonitor_1.healthMonitor.performHealthCheck();
        const statusCode = healthStatus.overall === 'healthy' ? 200 : 503;
        res.status(statusCode).json(healthStatus);
    }
    catch (error) {
        res.status(503).json({
            status: 'error',
            timestamp: new Date().toISOString(),
            error: error instanceof Error
                ? error.message
                : 'Comprehensive health check failed',
        });
    }
});
router.get('/ready', async (_req, res) => {
    try {
        const ready = await healthMonitor_1.healthMonitor.isSystemReady();
        const readiness = {
            status: ready ? 'ready' : 'not_ready',
            timestamp: new Date().toISOString(),
            checks: {
                database: (await (0, database_1.checkDatabaseHealth)()) ? 'ready' : 'not_ready',
                environment: !!(process.env.MONGODB_URI && process.env.JWT_SECRET)
                    ? 'ready'
                    : 'not_ready',
            },
        };
        res.status(readiness.status === 'ready' ? 200 : 503).json(readiness);
    }
    catch (error) {
        res.status(503).json({
            status: 'not_ready',
            timestamp: new Date().toISOString(),
            error: error instanceof Error ? error.message : 'Readiness check failed',
        });
    }
});
router.get('/live', (_req, res) => {
    const alive = healthMonitor_1.healthMonitor.isSystemAlive();
    res.json({
        status: alive ? 'alive' : 'dead',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        pid: process.pid,
    });
});
function getReadyStateText(readyState) {
    switch (readyState) {
        case 0:
            return 'disconnected';
        case 1:
            return 'connected';
        case 2:
            return 'connecting';
        case 3:
            return 'disconnecting';
        default:
            return 'unknown';
    }
}
exports.default = router;
//# sourceMappingURL=health.js.map