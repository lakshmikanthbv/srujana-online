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
Object.defineProperty(exports, "__esModule", { value: true });
exports.performanceMiddleware = exports.withPerformanceTracking = exports.performanceOptimizer = void 0;
const client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
const perf_hooks_1 = require("perf_hooks");
const costMonitor_1 = require("./costMonitor");
const logger_1 = require("./logger");
class PerformanceOptimizer {
    constructor() {
        this.isColdStart = true;
        this.metrics = [];
        this.cloudWatchClient = null;
        this.initStartTime = perf_hooks_1.performance.now();
        this.cloudWatchConfig = {
            namespace: 'SrujanaOnline/Lambda',
            dimensions: {
                Environment: process.env.NODE_ENV || 'development',
                FunctionName: process.env.AWS_LAMBDA_FUNCTION_NAME || 'local',
                Version: process.env.AWS_LAMBDA_FUNCTION_VERSION || '$LATEST',
            },
            enabled: process.env.NODE_ENV === 'production' &&
                !!process.env.AWS_LAMBDA_FUNCTION_NAME,
        };
        if (this.cloudWatchConfig.enabled) {
            this.cloudWatchClient = new client_cloudwatch_1.CloudWatchClient({
                region: process.env.AWS_REGION || 'ap-south-1',
            });
        }
        this.warmUpModules();
    }
    static getInstance() {
        if (!PerformanceOptimizer.instance) {
            PerformanceOptimizer.instance = new PerformanceOptimizer();
        }
        return PerformanceOptimizer.instance;
    }
    warmUpModules() {
        try {
            require('jsonwebtoken');
            require('bcryptjs');
            require('@aws-sdk/client-dynamodb');
            require('@aws-sdk/client-s3');
            this.preCompileRegexPatterns();
            this.initializeConnectionPools();
        }
        catch (error) {
            console.warn('Module warm-up failed:', error);
        }
    }
    preCompileRegexPatterns() {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{6,}$/;
        const fileNameRegex = /[^a-zA-Z0-9\s-]/g;
        emailRegex.test('test@example.com');
        passwordRegex.test('Test123');
        fileNameRegex.test('test-file-name');
    }
    async initializeConnectionPools() {
        const https = await Promise.resolve().then(() => __importStar(require('https')));
        const http = await Promise.resolve().then(() => __importStar(require('http')));
        const httpsAgent = new https.Agent({
            keepAlive: true,
            maxSockets: 5,
            maxFreeSockets: 2,
            timeout: 30000,
        });
        const httpAgent = new http.Agent({
            keepAlive: true,
            maxSockets: 5,
            maxFreeSockets: 2,
            timeout: 30000,
        });
        global.httpsAgent = httpsAgent;
        global.httpAgent = httpAgent;
    }
    markColdStartEnd() {
        if (this.isColdStart) {
            const initTime = perf_hooks_1.performance.now() - this.initStartTime;
            logger_1.logger.logColdStart(initTime, {
                memoryLimit: process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE,
                runtime: process.version,
            });
            this.isColdStart = false;
        }
    }
    startRequest() {
        const requestId = Math.random().toString(36).substring(7);
        const startTime = perf_hooks_1.performance.now();
        return { requestId, startTime };
    }
    recordMetrics(requestId, startTime, dbConnectionTime, statusCode, errorCount) {
        const totalTime = perf_hooks_1.performance.now() - startTime;
        const initTime = this.isColdStart
            ? perf_hooks_1.performance.now() - this.initStartTime
            : 0;
        const memoryUsed = process.memoryUsage().heapUsed / 1024 / 1024;
        const metrics = {
            coldStart: this.isColdStart,
            initTime,
            dbConnectionTime,
            requestProcessingTime: totalTime - (dbConnectionTime || 0),
            totalTime,
            memoryUsed,
            statusCode,
            errorCount: errorCount || 0,
        };
        this.metrics.push(metrics);
        if (this.metrics.length > 10) {
            this.metrics.shift();
        }
        this.sendMetricsToCloudWatch(metrics).catch(error => {
            console.warn('Failed to send metrics to CloudWatch:', error);
        });
        (0, logger_1.logInfo)(`Request ${requestId} performance metrics`, {
            requestId,
            coldStart: metrics.coldStart,
            totalTime: metrics.totalTime,
            dbConnectionTime: metrics.dbConnectionTime,
            processingTime: metrics.requestProcessingTime,
            memoryUsed: metrics.memoryUsed,
            statusCode: metrics.statusCode,
            errorCount: metrics.errorCount,
        });
        if (metrics.memoryUsed && metrics.totalTime) {
            costMonitor_1.costMonitor
                .trackLambdaInvocation(metrics.totalTime, metrics.memoryUsed)
                .catch(error => {
                (0, logger_1.logError)('Failed to track Lambda cost', error);
            });
        }
        return metrics;
    }
    async sendMetricsToCloudWatch(metrics) {
        if (!this.cloudWatchClient || !this.cloudWatchConfig.enabled) {
            return;
        }
        const metricData = [
            {
                MetricName: 'Duration',
                Value: metrics.totalTime,
                Unit: client_cloudwatch_1.StandardUnit.Milliseconds,
                Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(([Name, Value]) => ({
                    Name,
                    Value,
                })),
                Timestamp: new Date(),
            },
            {
                MetricName: 'ColdStart',
                Value: metrics.coldStart ? 1 : 0,
                Unit: client_cloudwatch_1.StandardUnit.Count,
                Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(([Name, Value]) => ({
                    Name,
                    Value,
                })),
                Timestamp: new Date(),
            },
            {
                MetricName: 'MemoryUtilization',
                Value: metrics.memoryUsed || 0,
                Unit: client_cloudwatch_1.StandardUnit.Bytes,
                Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(([Name, Value]) => ({
                    Name,
                    Value,
                })),
                Timestamp: new Date(),
            },
        ];
        try {
            if (metrics.dbConnectionTime) {
                metricData.push({
                    MetricName: 'DatabaseConnectionTime',
                    Value: metrics.dbConnectionTime,
                    Unit: client_cloudwatch_1.StandardUnit.Milliseconds,
                    Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(([Name, Value]) => ({
                        Name,
                        Value,
                    })),
                    Timestamp: new Date(),
                });
            }
            if (metrics.errorCount !== undefined) {
                metricData.push({
                    MetricName: 'Errors',
                    Value: metrics.errorCount,
                    Unit: client_cloudwatch_1.StandardUnit.Count,
                    Dimensions: Object.entries(this.cloudWatchConfig.dimensions).map(([Name, Value]) => ({
                        Name,
                        Value,
                    })),
                    Timestamp: new Date(),
                });
            }
            if (metrics.statusCode) {
                metricData.push({
                    MetricName: 'HTTPStatusCode',
                    Value: metrics.statusCode,
                    Unit: client_cloudwatch_1.StandardUnit.None,
                    Dimensions: [
                        ...Object.entries(this.cloudWatchConfig.dimensions).map(([Name, Value]) => ({
                            Name,
                            Value,
                        })),
                        {
                            Name: 'StatusCode',
                            Value: metrics.statusCode.toString(),
                        },
                    ],
                    Timestamp: new Date(),
                });
            }
            const command = new client_cloudwatch_1.PutMetricDataCommand({
                Namespace: this.cloudWatchConfig.namespace,
                MetricData: metricData,
            });
            await this.cloudWatchClient.send(command);
        }
        catch (error) {
            (0, logger_1.logError)('Error sending metrics to CloudWatch', error, {
                namespace: this.cloudWatchConfig.namespace,
                metricsCount: metricData.length,
            });
        }
    }
    getAverageMetrics() {
        if (this.metrics.length === 0) {
            return {};
        }
        const totals = this.metrics.reduce((acc, metric) => ({
            totalTime: acc.totalTime + metric.totalTime,
            dbConnectionTime: acc.dbConnectionTime + (metric.dbConnectionTime || 0),
            requestProcessingTime: acc.requestProcessingTime + (metric.requestProcessingTime || 0),
            coldStarts: acc.coldStarts + (metric.coldStart ? 1 : 0),
        }), {
            totalTime: 0,
            dbConnectionTime: 0,
            requestProcessingTime: 0,
            coldStarts: 0,
        });
        const count = this.metrics.length;
        return {
            totalTime: totals.totalTime / count,
            dbConnectionTime: totals.dbConnectionTime / count,
            requestProcessingTime: totals.requestProcessingTime / count,
            coldStart: totals.coldStarts > 0,
        };
    }
    optimizeMemory() {
        if (global.gc) {
            global.gc();
        }
        if (this.metrics.length > 5) {
            this.metrics = this.metrics.slice(-5);
        }
    }
    async sendCustomMetric(metricName, value, unit = client_cloudwatch_1.StandardUnit.Count, dimensions) {
        if (!this.cloudWatchClient || !this.cloudWatchConfig.enabled) {
            return;
        }
        try {
            const metricDimensions = {
                ...this.cloudWatchConfig.dimensions,
                ...dimensions,
            };
            const command = new client_cloudwatch_1.PutMetricDataCommand({
                Namespace: this.cloudWatchConfig.namespace,
                MetricData: [
                    {
                        MetricName: metricName,
                        Value: value,
                        Unit: unit,
                        Dimensions: Object.entries(metricDimensions).map(([Name, Value]) => ({
                            Name,
                            Value,
                        })),
                        Timestamp: new Date(),
                    },
                ],
            });
            await this.cloudWatchClient.send(command);
        }
        catch (error) {
            (0, logger_1.logError)(`Error sending custom metric ${metricName}`, error, {
                metricName,
                value,
                unit,
                dimensions,
            });
        }
    }
    async trackEndpointPerformance(endpoint, method, duration, statusCode) {
        await this.sendCustomMetric('EndpointDuration', duration, client_cloudwatch_1.StandardUnit.Milliseconds, {
            Endpoint: endpoint,
            Method: method,
            StatusCode: statusCode.toString(),
        });
        const isError = statusCode >= 400;
        await this.sendCustomMetric('EndpointRequests', 1, client_cloudwatch_1.StandardUnit.Count, {
            Endpoint: endpoint,
            Method: method,
            Status: isError ? 'Error' : 'Success',
        });
    }
    async trackDatabaseOperation(operation, duration, success) {
        await this.sendCustomMetric('DatabaseOperationDuration', duration, client_cloudwatch_1.StandardUnit.Milliseconds, {
            Operation: operation,
            Status: success ? 'Success' : 'Error',
        });
        await this.sendCustomMetric('DatabaseOperations', 1, client_cloudwatch_1.StandardUnit.Count, {
            Operation: operation,
            Status: success ? 'Success' : 'Error',
        });
    }
    getPerformanceRecommendations() {
        const recommendations = [];
        const avgMetrics = this.getAverageMetrics();
        if (avgMetrics.totalTime && avgMetrics.totalTime > 5000) {
            recommendations.push('Consider increasing Lambda memory allocation for better performance');
        }
        if (avgMetrics.dbConnectionTime && avgMetrics.dbConnectionTime > 2000) {
            recommendations.push('Database connection time is high - consider connection pooling optimization');
        }
        if (this.metrics.filter(m => m.coldStart).length >
            this.metrics.length * 0.3) {
            recommendations.push('High cold start rate - consider provisioned concurrency for production');
        }
        const avgMemory = this.metrics.reduce((sum, m) => sum + (m.memoryUsed || 0), 0) /
            this.metrics.length;
        if (avgMemory > 400) {
            recommendations.push('High memory usage detected - consider optimizing memory allocation');
        }
        const errorRate = this.metrics.filter(m => (m.errorCount || 0) > 0).length /
            this.metrics.length;
        if (errorRate > 0.05) {
            recommendations.push('High error rate detected - investigate error patterns');
        }
        return recommendations;
    }
    getPerformanceStatus() {
        const avgMetrics = this.getAverageMetrics();
        const recommendations = this.getPerformanceRecommendations();
        let status = 'healthy';
        if (recommendations.length > 2) {
            status = 'critical';
        }
        else if (recommendations.length > 0) {
            status = 'warning';
        }
        return {
            status,
            metrics: avgMetrics,
            recommendations,
        };
    }
}
exports.performanceOptimizer = PerformanceOptimizer.getInstance();
const withPerformanceTracking = (handler) => {
    return async (event, context, callback) => {
        const { requestId, startTime } = exports.performanceOptimizer.startRequest();
        let dbConnectionTime;
        try {
            exports.performanceOptimizer.markColdStartEnd();
            const dbStartTime = perf_hooks_1.performance.now();
            const result = await handler(event, context, callback);
            dbConnectionTime = perf_hooks_1.performance.now() - dbStartTime;
            exports.performanceOptimizer.recordMetrics(requestId, startTime, dbConnectionTime);
            if (Math.random() < 0.1) {
                exports.performanceOptimizer.optimizeMemory();
            }
            return result;
        }
        catch (error) {
            exports.performanceOptimizer.recordMetrics(requestId, startTime, dbConnectionTime);
            throw error;
        }
    };
};
exports.withPerformanceTracking = withPerformanceTracking;
const performanceMiddleware = (req, res, next) => {
    const { requestId, startTime } = exports.performanceOptimizer.startRequest();
    req.performance = {
        requestId,
        startTime,
    };
    res.on('finish', () => {
        const duration = perf_hooks_1.performance.now() - startTime;
        exports.performanceOptimizer.recordMetrics(requestId, startTime, undefined, res.statusCode);
        logger_1.logger.logRequest(req.method, req.originalUrl, res.statusCode, duration, requestId, req.user?.id, {
            userAgent: req.get('User-Agent'),
            ip: req.ip,
            contentLength: res.get('Content-Length'),
            referrer: req.get('Referrer'),
        });
    });
    next();
};
exports.performanceMiddleware = performanceMiddleware;
exports.default = exports.performanceOptimizer;
//# sourceMappingURL=performanceOptimizer.js.map