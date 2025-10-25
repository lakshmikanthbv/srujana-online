"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSystemAlive = exports.isSystemReady = exports.stopHealthMonitoring = exports.startHealthMonitoring = exports.getLastHealthCheck = exports.performHealthCheck = exports.healthMonitor = exports.HealthMonitor = void 0;
const client_s3_1 = require("@aws-sdk/client-s3");
const config_1 = __importDefault(require("../config"));
const DynamoDBService_1 = require("../services/DynamoDBService");
class HealthMonitor {
    constructor() {
        this.lastHealthCheck = null;
        this.healthCheckInterval = null;
    }
    static getInstance() {
        if (!HealthMonitor.instance) {
            HealthMonitor.instance = new HealthMonitor();
        }
        return HealthMonitor.instance;
    }
    async performHealthCheck() {
        const healthStatus = {
            overall: 'unknown',
            timestamp: new Date().toISOString(),
            environment: config_1.default.NODE_ENV || 'unknown',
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
        };
        const services = Object.values(healthStatus.services);
        healthStatus.summary.healthy = services.filter(s => s.status === 'healthy').length;
        healthStatus.summary.unhealthy = services.filter(s => s.status === 'unhealthy').length;
        healthStatus.summary.degraded = services.filter(s => s.status === 'degraded').length;
        if (healthStatus.summary.unhealthy > 0) {
            healthStatus.overall = 'unhealthy';
        }
        else if (healthStatus.summary.degraded > 0) {
            healthStatus.overall = 'degraded';
        }
        else {
            healthStatus.overall = 'healthy';
        }
        this.lastHealthCheck = healthStatus;
        return healthStatus;
    }
    async checkDatabaseHealth() {
        const startTime = Date.now();
        try {
            const isHealthy = await (0, DynamoDBService_1.checkDynamoDBHealth)();
            const dbStatus = (0, DynamoDBService_1.getDynamoDBStatus)();
            const responseTime = Date.now() - startTime;
            return {
                status: isHealthy ? 'healthy' : 'unhealthy',
                timestamp: new Date().toISOString(),
                responseTime,
                details: {
                    isConnected: dbStatus.isConnected,
                    region: dbStatus.region,
                    metrics: dbStatus.metrics,
                },
            };
        }
        catch (error) {
            return {
                status: 'unhealthy',
                timestamp: new Date().toISOString(),
                responseTime: Date.now() - startTime,
                error: error instanceof Error
                    ? error.message
                    : 'Database health check failed',
            };
        }
    }
    async checkAWSHealth() {
        const startTime = Date.now();
        try {
            const awsDetails = {
                s3: {
                    status: 'unknown',
                    bucket: config_1.default.AWS.S3_BUCKET_NAME,
                    region: config_1.default.AWS.REGION,
                    hasCredentials: !!(config_1.default.AWS.ACCESS_KEY_ID && config_1.default.AWS.SECRET_ACCESS_KEY),
                },
                lambda: {
                    environment: process.env.AWS_LAMBDA_FUNCTION_NAME
                        ? 'lambda'
                        : 'local',
                    functionName: process.env.AWS_LAMBDA_FUNCTION_NAME || 'N/A',
                    memorySize: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || 'N/A',
                },
            };
            if (config_1.default.AWS.S3_BUCKET_NAME) {
                try {
                    const s3Client = new client_s3_1.S3Client({
                        region: config_1.default.AWS.REGION,
                        credentials: config_1.default.AWS.ACCESS_KEY_ID && config_1.default.AWS.SECRET_ACCESS_KEY
                            ? {
                                accessKeyId: config_1.default.AWS.ACCESS_KEY_ID,
                                secretAccessKey: config_1.default.AWS.SECRET_ACCESS_KEY,
                            }
                            : undefined,
                    });
                    await s3Client.send(new client_s3_1.HeadBucketCommand({ Bucket: config_1.default.AWS.S3_BUCKET_NAME }));
                    awsDetails.s3.status = 'healthy';
                }
                catch (error) {
                    awsDetails.s3.status = 'unhealthy';
                    throw error;
                }
            }
            else {
                awsDetails.s3.status = 'not_configured';
            }
            const responseTime = Date.now() - startTime;
            const isHealthy = awsDetails.s3.status === 'healthy' ||
                awsDetails.s3.status === 'not_configured';
            return {
                status: isHealthy ? 'healthy' : 'unhealthy',
                timestamp: new Date().toISOString(),
                responseTime,
                details: awsDetails,
            };
        }
        catch (error) {
            return {
                status: 'unhealthy',
                timestamp: new Date().toISOString(),
                responseTime: Date.now() - startTime,
                error: error instanceof Error ? error.message : 'AWS health check failed',
            };
        }
    }
    async checkMemoryHealth() {
        const startTime = Date.now();
        try {
            const memUsage = process.memoryUsage();
            const totalMemory = memUsage.heapTotal;
            const usedMemory = memUsage.heapUsed;
            const memoryUsageRatio = usedMemory / totalMemory;
            const details = {
                usage: memUsage,
                usageRatio: memoryUsageRatio,
                threshold: 0.8,
                isHighUsage: memoryUsageRatio >= 0.8,
            };
            let status = 'healthy';
            let error;
            if (memoryUsageRatio >= 0.9) {
                status = 'unhealthy';
                error = `Critical memory usage: ${(memoryUsageRatio * 100).toFixed(1)}%`;
            }
            else if (memoryUsageRatio >= 0.8) {
                status = 'degraded';
                error = `High memory usage: ${(memoryUsageRatio * 100).toFixed(1)}%`;
            }
            return {
                status,
                timestamp: new Date().toISOString(),
                responseTime: Date.now() - startTime,
                error,
                details,
            };
        }
        catch (error) {
            return {
                status: 'unhealthy',
                timestamp: new Date().toISOString(),
                responseTime: Date.now() - startTime,
                error: error instanceof Error ? error.message : 'Memory health check failed',
            };
        }
    }
    async checkEnvironmentHealth() {
        const startTime = Date.now();
        try {
            const requiredVars = ['JWT_SECRET', 'NODE_ENV', 'DYNAMODB_TABLE_PREFIX'];
            const optionalVars = [
                'AWS_ACCESS_KEY_ID',
                'AWS_SECRET_ACCESS_KEY',
                'S3_BUCKET_NAME',
                'AWS_REGION',
            ];
            const missingRequired = requiredVars.filter(varName => !process.env[varName]);
            const missingOptional = optionalVars.filter(varName => !process.env[varName]);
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
            };
            let status = 'healthy';
            let error;
            if (missingRequired.length > 0) {
                status = 'unhealthy';
                error = `Missing required environment variables: ${missingRequired.join(', ')}`;
            }
            else if (missingOptional.length > 0) {
                status = 'degraded';
                error = `Missing optional environment variables: ${missingOptional.join(', ')}`;
            }
            return {
                status,
                timestamp: new Date().toISOString(),
                responseTime: Date.now() - startTime,
                error,
                details,
            };
        }
        catch (error) {
            return {
                status: 'unhealthy',
                timestamp: new Date().toISOString(),
                responseTime: Date.now() - startTime,
                error: error instanceof Error
                    ? error.message
                    : 'Environment health check failed',
            };
        }
    }
    getLastHealthCheck() {
        return this.lastHealthCheck;
    }
    startContinuousMonitoring(intervalMs = 60000) {
        if (this.healthCheckInterval) {
            clearInterval(this.healthCheckInterval);
        }
        this.healthCheckInterval = setInterval(async () => {
            try {
                await this.performHealthCheck();
                console.log(`🏥 Health check completed at ${new Date().toISOString()}`);
            }
            catch (error) {
                console.error('❌ Health check failed:', error);
            }
        }, intervalMs);
        console.log(`🏥 Started continuous health monitoring (interval: ${intervalMs}ms)`);
    }
    stopContinuousMonitoring() {
        if (this.healthCheckInterval) {
            clearInterval(this.healthCheckInterval);
            this.healthCheckInterval = null;
            console.log('🏥 Stopped continuous health monitoring');
        }
    }
    async isSystemReady() {
        try {
            const { checkDynamoDBHealth } = await Promise.resolve().then(() => __importStar(require('../services/DynamoDBService')));
            const dbHealthy = await checkDynamoDBHealth();
            const hasRequiredEnvVars = !!(process.env.JWT_SECRET && process.env.DYNAMODB_TABLE_PREFIX);
            return dbHealthy && hasRequiredEnvVars;
        }
        catch (error) {
            return false;
        }
    }
    isSystemAlive() {
        return true;
    }
}
exports.HealthMonitor = HealthMonitor;
exports.healthMonitor = HealthMonitor.getInstance();
const performHealthCheck = () => exports.healthMonitor.performHealthCheck();
exports.performHealthCheck = performHealthCheck;
const getLastHealthCheck = () => exports.healthMonitor.getLastHealthCheck();
exports.getLastHealthCheck = getLastHealthCheck;
const startHealthMonitoring = (intervalMs) => exports.healthMonitor.startContinuousMonitoring(intervalMs);
exports.startHealthMonitoring = startHealthMonitoring;
const stopHealthMonitoring = () => exports.healthMonitor.stopContinuousMonitoring();
exports.stopHealthMonitoring = stopHealthMonitoring;
const isSystemReady = () => exports.healthMonitor.isSystemReady();
exports.isSystemReady = isSystemReady;
const isSystemAlive = () => exports.healthMonitor.isSystemAlive();
exports.isSystemAlive = isSystemAlive;
//# sourceMappingURL=healthMonitor.js.map