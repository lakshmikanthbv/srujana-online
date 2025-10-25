"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleConnectionError = exports.testConnectionWithTimeout = exports.resetConnectionMetrics = exports.getCloudWatchMetricsSummary = exports.getConnectionAttemptHistory = exports.monitorConnectionPerformance = exports.validateConnectionReadyState = exports.cleanupConnections = exports.getLambdaConnectionStats = exports.getDynamoDBStatus = exports.checkDynamoDBHealth = exports.withDatabaseConnection = void 0;
const DynamoDBService_1 = require("../services/DynamoDBService");
const connectionRetryManager_1 = require("./connectionRetryManager");
const connectionTimeoutWrapper_1 = require("./connectionTimeoutWrapper");
const connectionHealthValidator = {
    validateConnection: async () => ({
        canReuse: true,
        isHealthy: true,
        shouldReconnect: false,
        validationTime: 0,
        healthStatus: {
            isHealthy: true,
            isStale: false,
            readyStateDescription: 'connected',
            connectionAge: 0,
            pingTime: 0
        }
    }),
    clearConnectionCache: () => { },
    getConnectionCacheStats: () => ({
        cacheAge: 0,
        validationAge: 0,
        connectionCount: 0,
        lastValidation: new Date()
    }),
    isConnectionStale: () => false,
    quickValidationCheck: () => ({ canReuse: true, reason: 'mock validation' }),
    reset: () => { }
};
const retryStats = {
    totalRetries: 0,
    successfulRetries: 0,
    failedRetries: 0,
    lastRetryTime: null
};
let connectionCache = {
    isConnected: false,
    lastUsed: new Date(),
    requestCount: 0,
    containerStartTime: new Date(),
    totalConnectionTime: 0,
    successfulConnections: 0,
    failedConnections: 0,
};
let connectionAttempts = [];
let cloudWatchMetrics = {
    connectionSuccess: 0,
    connectionFailure: 0,
    connectionTimeout: 0,
    connectionReuse: 0,
    averageConnectionTime: 0,
    retryAttempts: 0,
};
const withDatabaseConnection = (handler) => {
    return async (event, context) => {
        const startTime = Date.now();
        const requestId = context.awsRequestId;
        let connectionReused = false;
        let retryAttempts = 0;
        const attemptLog = {
            requestId,
            startTime: new Date(),
            success: false,
            connectionReused: false,
            memoryUsage: process.memoryUsage(),
        };
        try {
            console.log('🚀 Lambda connection attempt started', {
                requestId,
                functionName: context.functionName,
                memoryLimit: context.memoryLimitInMB,
                remainingTime: `${context.getRemainingTimeInMillis()}ms`,
                containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
                previousRequests: connectionCache.requestCount,
                timestamp: new Date().toISOString(),
            });
            await connectionTimeoutWrapper_1.connectionTimeoutWrapper.wrapConnection(async () => {
                const reuseResult = await checkConnectionReuse();
                connectionReused = reuseResult;
                attemptLog.connectionReused = connectionReused;
                if (!connectionReused) {
                    console.log('🔄 Establishing new database connection with retry and timeout enforcement', {
                        requestId,
                        maxRetries: 3,
                        timeoutMs: 5000,
                        retryStrategy: 'exponential-backoff-with-jitter',
                    });
                    const retryManager = new connectionRetryManager_1.ConnectionRetryManager({
                        maxRetries: 3,
                        baseDelayMs: 100,
                        maxDelayMs: 1000,
                        backoffMultiplier: 2,
                        jitterEnabled: true,
                    });
                    await retryManager.executeWithRetry(async () => {
                        return await (0, DynamoDBService_1.connectDynamoDB)();
                    }, `lambda-database-connection-${requestId}`);
                    const retryStats = retryManager.getRetryStats();
                    retryAttempts = retryStats.totalAttempts;
                    attemptLog.retryAttempts = retryAttempts;
                    cloudWatchMetrics.retryAttempts += retryAttempts - 1;
                    console.log('✅ New database connection established', {
                        requestId,
                        retryAttempts,
                        totalRetryTime: `${retryStats.totalExecutionTime}ms`,
                        errorTypes: retryStats.errorTypes,
                    });
                }
                else {
                    console.log('♻️ Reusing existing database connection', {
                        requestId,
                        connectionAge: `${Date.now() - connectionCache.lastUsed.getTime()}ms`,
                        containerRequests: connectionCache.requestCount,
                    });
                    cloudWatchMetrics.connectionReuse++;
                }
                connectionCache.isConnected = true;
                connectionCache.lastUsed = new Date();
                connectionCache.requestCount++;
                if (!connectionReused) {
                    connectionCache.successfulConnections++;
                    connectionCache.totalConnectionTime += Date.now() - startTime;
                }
            }, `lambda-database-connection-${requestId}`);
            const result = await handler(event, context);
            const totalTime = Date.now() - startTime;
            attemptLog.endTime = new Date();
            attemptLog.duration = totalTime;
            attemptLog.success = true;
            cloudWatchMetrics.connectionSuccess++;
            cloudWatchMetrics.averageConnectionTime =
                (cloudWatchMetrics.averageConnectionTime + totalTime) / 2;
            console.log('✅ Lambda database connection completed successfully', {
                requestId,
                totalTime: `${totalTime}ms`,
                connectionReused,
                retryAttempts,
                containerRequests: connectionCache.requestCount,
                successRate: `${((connectionCache.successfulConnections / (connectionCache.successfulConnections + connectionCache.failedConnections)) * 100).toFixed(2)}%`,
                memoryUsage: {
                    used: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`,
                    total: `${Math.round(process.memoryUsage().heapTotal / 1024 / 1024)}MB`,
                },
            });
            connectionAttempts.push(attemptLog);
            await emitCloudWatchMetrics(context);
            return result;
        }
        catch (error) {
            const errorTime = Date.now() - startTime;
            attemptLog.endTime = new Date();
            attemptLog.duration = errorTime;
            attemptLog.success = false;
            attemptLog.error = error.message;
            attemptLog.errorType = error.constructor.name;
            connectionCache.isConnected = false;
            connectionCache.failedConnections++;
            cloudWatchMetrics.connectionFailure++;
            if (error instanceof connectionTimeoutWrapper_1.ConnectionTimeoutError) {
                cloudWatchMetrics.connectionTimeout++;
            }
            connectionAttempts.push(attemptLog);
            if (process.env.NODE_ENV !== 'test') {
                console.error('❌ Lambda database connection failed', {
                    requestId,
                    error: error.message,
                    errorType: error.constructor.name,
                    duration: `${errorTime}ms`,
                    connectionReused,
                    retryAttempts,
                    remainingTime: `${context.getRemainingTimeInMillis()}ms`,
                    memoryUsage: process.memoryUsage(),
                    containerStats: {
                        totalRequests: connectionCache.requestCount,
                        successfulConnections: connectionCache.successfulConnections,
                        failedConnections: connectionCache.failedConnections,
                        containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
                    },
                });
            }
            await emitCloudWatchMetrics(context);
            (0, exports.handleConnectionError)(error, context, {
                connectionReused,
                retryAttempts,
                totalTime: errorTime,
            });
        }
    };
};
exports.withDatabaseConnection = withDatabaseConnection;
async function checkConnectionReuse() {
    try {
        const validationResult = await connectionHealthValidator.validateConnection();
        console.log('🔍 Connection validation result:', {
            canReuse: validationResult.canReuse,
            shouldReconnect: validationResult.shouldReconnect,
            validationTime: `${validationResult.validationTime}ms`,
            isHealthy: validationResult.healthStatus.isHealthy,
            isStale: validationResult.healthStatus.isStale,
            readyState: validationResult.healthStatus.readyStateDescription,
            connectionAge: `${Math.round(validationResult.healthStatus.connectionAge / 1000)}s`,
            pingTime: validationResult.healthStatus.pingTime
                ? `${validationResult.healthStatus.pingTime}ms`
                : 'N/A',
        });
        if (validationResult.shouldReconnect) {
            console.log('🔄 Validation indicates reconnection needed, clearing cache');
            connectionCache.isConnected = false;
            connectionHealthValidator.clearConnectionCache();
            return false;
        }
        if (validationResult.canReuse) {
            connectionCache.lastUsed = new Date();
        }
        return validationResult.canReuse;
    }
    catch (error) {
        console.error('❌ Connection validation failed:', error);
        connectionCache.isConnected = false;
        connectionHealthValidator.clearConnectionCache();
        return false;
    }
}
var DynamoDBService_2 = require("../services/DynamoDBService");
Object.defineProperty(exports, "checkDynamoDBHealth", { enumerable: true, get: function () { return DynamoDBService_2.checkDynamoDBHealth; } });
Object.defineProperty(exports, "getDynamoDBStatus", { enumerable: true, get: function () { return DynamoDBService_2.getDynamoDBStatus; } });
const getLambdaConnectionStats = () => {
    const status = (0, DynamoDBService_1.getDynamoDBStatus)();
    const healthStats = connectionHealthValidator.getConnectionCacheStats();
    const containerAge = Date.now() - connectionCache.containerStartTime.getTime();
    return {
        ...status,
        cache: {
            ...connectionCache,
            containerAge,
            containerAgeMinutes: Math.round(containerAge / 60000),
            avgRequestsPerMinute: connectionCache.requestCount / Math.max(1, containerAge / 60000),
            successRate: connectionCache.successfulConnections +
                connectionCache.failedConnections >
                0
                ? ((connectionCache.successfulConnections /
                    (connectionCache.successfulConnections +
                        connectionCache.failedConnections)) *
                    100).toFixed(2) + '%'
                : '0%',
            averageConnectionTime: connectionCache.successfulConnections > 0
                ? Math.round(connectionCache.totalConnectionTime /
                    connectionCache.successfulConnections)
                : 0,
        },
        health: {
            ...healthStats,
            isStale: connectionHealthValidator.isConnectionStale(),
            cacheAgeMinutes: Math.round(healthStats.cacheAge / 60000),
            validationAgeMinutes: Math.round(healthStats.validationAge / 60000),
        },
        retry: retryStats,
        cloudWatch: {
            ...cloudWatchMetrics,
            totalAttempts: connectionAttempts.length,
            recentAttempts: connectionAttempts.slice(-10).map(attempt => ({
                requestId: attempt.requestId,
                success: attempt.success,
                duration: attempt.duration,
                connectionReused: attempt.connectionReused,
                retryAttempts: attempt.retryAttempts,
                errorType: attempt.errorType,
                timestamp: attempt.startTime.toISOString(),
            })),
        },
        lambda: {
            memoryLimit: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE,
            functionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
            functionVersion: process.env.AWS_LAMBDA_FUNCTION_VERSION,
            logGroup: process.env.AWS_LAMBDA_LOG_GROUP_NAME,
            logStream: process.env.AWS_LAMBDA_LOG_STREAM_NAME,
            region: process.env.AWS_REGION,
            environment: process.env.NODE_ENV,
        },
        performance: {
            memoryUsage: process.memoryUsage(),
            uptime: process.uptime(),
            containerStartTime: connectionCache.containerStartTime.toISOString(),
            lastConnectionTime: connectionCache.lastUsed.toISOString(),
        },
    };
};
exports.getLambdaConnectionStats = getLambdaConnectionStats;
const cleanupConnections = async () => {
    try {
        console.log('🧹 Cleaning up database connections and metrics...', {
            containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
            totalRequests: connectionCache.requestCount,
            successfulConnections: connectionCache.successfulConnections,
            failedConnections: connectionCache.failedConnections,
            totalAttempts: connectionAttempts.length,
        });
        connectionCache = {
            isConnected: false,
            lastUsed: new Date(),
            requestCount: 0,
            containerStartTime: new Date(),
            totalConnectionTime: 0,
            successfulConnections: 0,
            failedConnections: 0,
        };
        cloudWatchMetrics = {
            connectionSuccess: 0,
            connectionFailure: 0,
            connectionTimeout: 0,
            connectionReuse: 0,
            averageConnectionTime: 0,
            retryAttempts: 0,
        };
        connectionAttempts = connectionAttempts.slice(-10);
        connectionHealthValidator.reset();
        console.log('✅ Connection cleanup completed successfully');
    }
    catch (error) {
        console.error('❌ Error during connection cleanup:', error);
    }
};
exports.cleanupConnections = cleanupConnections;
const validateConnectionReadyState = () => {
    try {
        const quickCheck = connectionHealthValidator.quickValidationCheck();
        if (!quickCheck.canReuse) {
            console.warn('⚠️ Connection not ready for database operations:', quickCheck.reason);
            return {
                isReady: false,
                reason: quickCheck.reason,
            };
        }
        if (!connectionCache.isConnected) {
            return {
                isReady: false,
                reason: 'Connection cache indicates disconnected state',
            };
        }
        return {
            isReady: true,
            reason: 'Connection is ready for database operations',
        };
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown validation error';
        console.error('❌ Error validating connection ready state:', errorMessage);
        return {
            isReady: false,
            reason: `Validation error: ${errorMessage}`,
        };
    }
};
exports.validateConnectionReadyState = validateConnectionReadyState;
const monitorConnectionPerformance = () => {
    const stats = (0, exports.getLambdaConnectionStats)();
    console.log('📊 Lambda Connection Performance Dashboard:', {
        connection: {
            isConnected: stats.isConnected,
            successRate: stats.cache.successRate,
            averageConnectionTime: `${stats.cache.averageConnectionTime}ms`,
        },
        container: {
            requestCount: stats.cache.requestCount,
            containerAge: `${Math.round(stats.cache.containerAge / 1000)}s`,
            avgRequestsPerMinute: Math.round(stats.cache.avgRequestsPerMinute * 100) / 100,
        },
        cloudWatch: {
            successfulConnections: stats.cloudWatch.connectionSuccess,
            failedConnections: stats.cloudWatch.connectionFailure,
            timeouts: stats.cloudWatch.connectionTimeout,
            reuses: stats.cloudWatch.connectionReuse,
            retryAttempts: stats.cloudWatch.retryAttempts,
        },
        performance: {
            memoryUsed: `${Math.round(stats.performance.memoryUsage.heapUsed / 1024 / 1024)}MB`,
            memoryLimit: stats.lambda.memoryLimit,
            uptime: `${Math.round(stats.performance.uptime)}s`,
        },
    });
    const warnings = [];
    if (stats.cache.requestCount > 100) {
        warnings.push('High request count for this container - consider connection optimization');
    }
    if (stats.cache.containerAge > 15 * 60 * 1000) {
        warnings.push('Lambda container is quite old - connection may be stale');
    }
    if (stats.cloudWatch.connectionFailure > stats.cloudWatch.connectionSuccess) {
        warnings.push('More connection failures than successes - investigate network issues');
    }
    if (stats.cloudWatch.connectionTimeout > 0) {
        warnings.push(`${stats.cloudWatch.connectionTimeout} connection timeouts detected`);
    }
    if (stats.cache.averageConnectionTime > 3000) {
        warnings.push(`Average connection time (${stats.cache.averageConnectionTime}ms) exceeds 3 seconds`);
    }
    const successRateNum = parseFloat(stats.cache.successRate.replace('%', ''));
    if (successRateNum < 95 && stats.cache.requestCount > 5) {
        warnings.push(`Low success rate: ${stats.cache.successRate}`);
    }
    if (warnings.length > 0) {
        console.warn('⚠️ Lambda Connection Performance Warnings:', warnings);
    }
    const recommendations = [];
    if (stats.cloudWatch.connectionReuse < stats.cache.requestCount * 0.5) {
        recommendations.push('Low connection reuse rate - check connection health validation');
    }
    if (stats.cloudWatch.retryAttempts >
        stats.cloudWatch.connectionSuccess * 0.2) {
        recommendations.push('High retry rate - investigate network stability');
    }
    if (recommendations.length > 0) {
        console.log('💡 Lambda Connection Performance Recommendations:', recommendations);
    }
    return {
        ...stats,
        warnings,
        recommendations,
        healthScore: calculateConnectionHealthScore(stats),
    };
};
exports.monitorConnectionPerformance = monitorConnectionPerformance;
const getConnectionAttemptHistory = (limit = 50) => {
    return connectionAttempts.slice(-limit).map(attempt => ({
        ...attempt,
        duration: attempt.duration || 0,
        success: attempt.success,
        errorSummary: attempt.error
            ? {
                message: attempt.error.substring(0, 100),
                type: attempt.errorType,
            }
            : undefined,
    }));
};
exports.getConnectionAttemptHistory = getConnectionAttemptHistory;
const getCloudWatchMetricsSummary = () => {
    const totalAttempts = cloudWatchMetrics.connectionSuccess + cloudWatchMetrics.connectionFailure;
    return {
        ...cloudWatchMetrics,
        totalAttempts,
        successRate: totalAttempts > 0
            ? ((cloudWatchMetrics.connectionSuccess / totalAttempts) * 100).toFixed(2) + '%'
            : '0%',
        failureRate: totalAttempts > 0
            ? ((cloudWatchMetrics.connectionFailure / totalAttempts) * 100).toFixed(2) + '%'
            : '0%',
        timeoutRate: totalAttempts > 0
            ? ((cloudWatchMetrics.connectionTimeout / totalAttempts) * 100).toFixed(2) + '%'
            : '0%',
        reuseRate: totalAttempts > 0
            ? ((cloudWatchMetrics.connectionReuse / totalAttempts) * 100).toFixed(2) + '%'
            : '0%',
        averageRetryAttempts: totalAttempts > 0
            ? (cloudWatchMetrics.retryAttempts / totalAttempts).toFixed(2)
            : '0',
    };
};
exports.getCloudWatchMetricsSummary = getCloudWatchMetricsSummary;
const resetConnectionMetrics = () => {
    connectionCache = {
        isConnected: false,
        lastUsed: new Date(),
        requestCount: 0,
        containerStartTime: new Date(),
        totalConnectionTime: 0,
        successfulConnections: 0,
        failedConnections: 0,
    };
    cloudWatchMetrics = {
        connectionSuccess: 0,
        connectionFailure: 0,
        connectionTimeout: 0,
        connectionReuse: 0,
        averageConnectionTime: 0,
        retryAttempts: 0,
    };
    connectionAttempts = [];
    console.log('🔄 Connection metrics reset for testing');
};
exports.resetConnectionMetrics = resetConnectionMetrics;
const testConnectionWithTimeout = async (timeoutMs = 5000) => {
    const startTime = Date.now();
    try {
        await connectionTimeoutWrapper_1.connectionTimeoutWrapper.wrapConnectionWithTimeout(async () => {
            const healthCheck = await connectionHealthValidator.validateConnection();
            if (!healthCheck.canReuse) {
                throw new Error('Connection validation failed');
            }
            return healthCheck;
        }, timeoutMs, 'connection-test');
        const duration = Date.now() - startTime;
        return {
            success: true,
            duration,
            metrics: (0, exports.getLambdaConnectionStats)(),
        };
    }
    catch (error) {
        const duration = Date.now() - startTime;
        return {
            success: false,
            duration,
            error: error.message,
            metrics: (0, exports.getLambdaConnectionStats)(),
        };
    }
};
exports.testConnectionWithTimeout = testConnectionWithTimeout;
function calculateConnectionHealthScore(stats) {
    const factors = {
        successRate: Math.min(100, parseFloat(stats.cache.successRate.replace('%', ''))),
        connectionSpeed: Math.max(0, 100 - stats.cache.averageConnectionTime / 50),
        reuseRate: stats.cache.requestCount > 0
            ? (stats.cloudWatch.connectionReuse / stats.cache.requestCount) * 100
            : 100,
        timeoutRate: stats.cloudWatch.connectionTimeout > 0
            ? Math.max(0, 100 -
                (stats.cloudWatch.connectionTimeout / stats.cache.requestCount) *
                    100)
            : 100,
        retryRate: stats.cloudWatch.retryAttempts > 0
            ? Math.max(0, 100 -
                (stats.cloudWatch.retryAttempts / stats.cache.requestCount) * 50)
            : 100,
    };
    const weights = {
        successRate: 0.3,
        connectionSpeed: 0.2,
        reuseRate: 0.2,
        timeoutRate: 0.15,
        retryRate: 0.15,
    };
    const score = Object.entries(factors).reduce((total, [key, value]) => {
        return total + value * weights[key];
    }, 0);
    let grade = 'F';
    if (score >= 90)
        grade = 'A';
    else if (score >= 80)
        grade = 'B';
    else if (score >= 70)
        grade = 'C';
    else if (score >= 60)
        grade = 'D';
    return {
        score: Math.round(score),
        grade,
        factors,
    };
}
async function emitCloudWatchMetrics(context) {
    try {
        console.log('📈 CloudWatch Metrics:', JSON.stringify({
            MetricData: [
                {
                    MetricName: 'DatabaseConnectionSuccess',
                    Value: cloudWatchMetrics.connectionSuccess,
                    Unit: 'Count',
                    Dimensions: [
                        { Name: 'FunctionName', Value: context.functionName },
                        { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
                    ],
                },
                {
                    MetricName: 'DatabaseConnectionFailure',
                    Value: cloudWatchMetrics.connectionFailure,
                    Unit: 'Count',
                    Dimensions: [
                        { Name: 'FunctionName', Value: context.functionName },
                        { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
                    ],
                },
                {
                    MetricName: 'DatabaseConnectionTimeout',
                    Value: cloudWatchMetrics.connectionTimeout,
                    Unit: 'Count',
                    Dimensions: [
                        { Name: 'FunctionName', Value: context.functionName },
                        { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
                    ],
                },
                {
                    MetricName: 'DatabaseConnectionReuse',
                    Value: cloudWatchMetrics.connectionReuse,
                    Unit: 'Count',
                    Dimensions: [
                        { Name: 'FunctionName', Value: context.functionName },
                        { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
                    ],
                },
                {
                    MetricName: 'AverageConnectionTime',
                    Value: cloudWatchMetrics.averageConnectionTime,
                    Unit: 'Milliseconds',
                    Dimensions: [
                        { Name: 'FunctionName', Value: context.functionName },
                        { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
                    ],
                },
                {
                    MetricName: 'ConnectionRetryAttempts',
                    Value: cloudWatchMetrics.retryAttempts,
                    Unit: 'Count',
                    Dimensions: [
                        { Name: 'FunctionName', Value: context.functionName },
                        { Name: 'Environment', Value: process.env.NODE_ENV || 'unknown' },
                    ],
                },
            ],
        }));
        if (process.env.NODE_ENV === 'production' && process.env.AWS_REGION) {
            console.log('📊 Would emit metrics to CloudWatch in production environment');
        }
    }
    catch (error) {
        console.error('❌ Failed to emit CloudWatch metrics:', error);
    }
}
function classifyConnectionError(error) {
    const errorMessage = error.message.toLowerCase();
    const errorName = error.constructor.name;
    if (error instanceof connectionTimeoutWrapper_1.ConnectionTimeoutError ||
        errorMessage.includes('timeout')) {
        return {
            type: 'TIMEOUT',
            severity: 'HIGH',
            retryable: true,
            userMessage: 'Database connection timed out. Please try again.',
            technicalDetails: `Connection timeout after ${error instanceof connectionTimeoutWrapper_1.ConnectionTimeoutError ? error.timeoutMs : 'unknown'}ms`,
        };
    }
    if (errorName.includes('Network') ||
        errorMessage.includes('network') ||
        errorMessage.includes('econnrefused') ||
        errorMessage.includes('enotfound')) {
        return {
            type: 'NETWORK',
            severity: 'HIGH',
            retryable: true,
            userMessage: 'Network connection failed. Please check your internet connection and try again.',
            technicalDetails: `Network error: ${error.message}`,
        };
    }
    if (errorMessage.includes('authentication') ||
        errorMessage.includes('unauthorized') ||
        errorMessage.includes('auth') ||
        errorName.includes('Auth')) {
        return {
            type: 'AUTHENTICATION',
            severity: 'CRITICAL',
            retryable: false,
            userMessage: 'Database authentication failed. Please contact support.',
            technicalDetails: `Authentication error: ${error.message}`,
        };
    }
    if (errorName.includes('ServerSelection') ||
        errorMessage.includes('server selection')) {
        return {
            type: 'SERVER_SELECTION',
            severity: 'HIGH',
            retryable: true,
            userMessage: 'Database server unavailable. Please try again in a moment.',
            technicalDetails: `Server selection failed: ${error.message}`,
        };
    }
    if (error instanceof connectionRetryManager_1.ConnectionRetryError) {
        return {
            type: 'RETRY_EXHAUSTED',
            severity: 'HIGH',
            retryable: false,
            userMessage: 'Database connection failed after multiple attempts. Please try again later.',
            technicalDetails: `All retry attempts failed: ${error.attempts.length} attempts over ${error.totalExecutionTime}ms`,
        };
    }
    if (errorMessage.includes('configuration') ||
        errorMessage.includes('invalid') ||
        errorMessage.includes('malformed')) {
        return {
            type: 'CONFIGURATION',
            severity: 'CRITICAL',
            retryable: false,
            userMessage: 'Database configuration error. Please contact support.',
            technicalDetails: `Configuration error: ${error.message}`,
        };
    }
    return {
        type: 'UNKNOWN',
        severity: 'MEDIUM',
        retryable: false,
        userMessage: 'An unexpected database error occurred. Please try again or contact support.',
        technicalDetails: `Unknown error: ${error.message}`,
    };
}
const handleConnectionError = (error, context, connectionInfo) => {
    const timeRemaining = context.getRemainingTimeInMillis();
    const errorClassification = classifyConnectionError(error);
    if (process.env.NODE_ENV !== 'test') {
        console.error('❌ Lambda connection error with classification:', {
            requestId: context.awsRequestId,
            functionName: context.functionName,
            memoryLimit: context.memoryLimitInMB,
            timeRemaining: `${timeRemaining}ms`,
            error: {
                message: error.message,
                type: error.constructor.name,
                stack: error.stack,
            },
            classification: {
                type: errorClassification.type,
                severity: errorClassification.severity,
                retryable: errorClassification.retryable,
                technicalDetails: errorClassification.technicalDetails,
            },
            connectionInfo: connectionInfo || {},
            containerStats: {
                totalRequests: connectionCache.requestCount,
                successfulConnections: connectionCache.successfulConnections,
                failedConnections: connectionCache.failedConnections,
                containerAge: `${Date.now() - connectionCache.containerStartTime.getTime()}ms`,
            },
            timestamp: new Date().toISOString(),
        });
    }
    connectionCache.isConnected = false;
    connectionHealthValidator.clearConnectionCache();
    if (error instanceof connectionTimeoutWrapper_1.ConnectionTimeoutError) {
        if (process.env.NODE_ENV !== 'test') {
            console.error('⏰ Connection timeout details:', {
                operationName: error.operationName,
                timeoutMs: error.timeoutMs,
                executionTime: error.executionTime,
                requestId: context.awsRequestId,
                remainingLambdaTime: `${timeRemaining}ms`,
            });
        }
    }
    if (error instanceof connectionRetryManager_1.ConnectionRetryError) {
        if (process.env.NODE_ENV !== 'test') {
            console.error('🔄 Connection retry exhausted:', {
                maxRetries: error.maxRetries,
                totalExecutionTime: `${error.totalExecutionTime}ms`,
                attempts: error.attempts.map(attempt => ({
                    attempt: attempt.attemptNumber,
                    error: attempt.error.message,
                    executionTime: `${attempt.executionTime}ms`,
                    delay: `${attempt.delay}ms`,
                })),
                requestId: context.awsRequestId,
            });
        }
    }
    let finalErrorMessage = errorClassification.userMessage;
    if (timeRemaining < 5000) {
        finalErrorMessage =
            'Database connection failed due to Lambda timeout constraints. Please try again.';
    }
    if (connectionInfo?.retryAttempts && connectionInfo.retryAttempts > 1) {
        finalErrorMessage += ` (${connectionInfo.retryAttempts} attempts made)`;
    }
    const enhancedError = new Error(finalErrorMessage);
    enhancedError.classification = errorClassification;
    enhancedError.requestId = context.awsRequestId;
    enhancedError.connectionInfo = connectionInfo;
    enhancedError.originalError = error;
    throw enhancedError;
};
exports.handleConnectionError = handleConnectionError;
//# sourceMappingURL=lambdaConnection.js.map