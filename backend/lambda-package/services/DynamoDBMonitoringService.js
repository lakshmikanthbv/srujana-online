"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBMonitoringService = exports.DynamoDBMonitoringService = void 0;
const client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
const config_1 = __importDefault(require("../config"));
class DynamoDBMonitoringService {
    constructor() {
        this.metricsBuffer = [];
        this.operationMetrics = [];
        this.userActivityMetrics = [];
        this.systemHealthMetrics = [];
        this.METRICS_NAMESPACE = 'SrujanaOnline/DynamoDB';
        this.BUFFER_SIZE = 20;
        this.FLUSH_INTERVAL = 30000;
        this.METRICS_RETENTION = 24 * 60 * 60 * 1000;
        this.alertThresholds = {
            errorRateThreshold: 5,
            responseTimeThreshold: 3000,
            capacityUtilizationThreshold: 80,
            freeTierUsageThreshold: 85
        };
        this.freeTierUsage = {
            readCapacityUnits: 0,
            writeCapacityUnits: 0,
            storageBytes: 0,
            lastReset: Date.now(),
            monthlyLimits: {
                readCapacityUnits: 25 * 60 * 60 * 24 * 30,
                writeCapacityUnits: 25 * 60 * 60 * 24 * 30,
                storageBytes: 25 * 1024 * 1024 * 1024
            }
        };
        this.cloudWatchClient = new client_cloudwatch_1.CloudWatchClient({
            region: config_1.default.AWS_REGION || 'us-east-1',
            ...(config_1.default.AWS_ACCESS_KEY_ID && {
                credentials: {
                    accessKeyId: config_1.default.AWS_ACCESS_KEY_ID,
                    secretAccessKey: config_1.default.AWS_SECRET_ACCESS_KEY
                }
            })
        });
        this.startMetricsFlushTimer();
        this.startCleanupTimer();
    }
    trackOperation(metrics) {
        this.operationMetrics.push(metrics);
        const dimensions = [
            { Name: 'Operation', Value: metrics.operation },
            { Name: 'TableName', Value: metrics.tableName }
        ];
        if (metrics.indexName) {
            dimensions.push({ Name: 'IndexName', Value: metrics.indexName });
        }
        this.addMetric({
            MetricName: 'ExecutionTime',
            Value: metrics.executionTime,
            Unit: 'Milliseconds',
            Dimensions: dimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        this.addMetric({
            MetricName: 'ItemCount',
            Value: metrics.itemCount,
            Unit: 'Count',
            Dimensions: dimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        if (metrics.consumedCapacity) {
            this.addMetric({
                MetricName: 'ConsumedCapacity',
                Value: metrics.consumedCapacity,
                Unit: 'Count',
                Dimensions: dimensions,
                Timestamp: new Date(metrics.timestamp)
            });
            this.updateFreeTierUsage(metrics.consumedCapacity, 0);
        }
        this.addMetric({
            MetricName: metrics.success ? 'SuccessCount' : 'ErrorCount',
            Value: 1,
            Unit: 'Count',
            Dimensions: dimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        if (!metrics.success && metrics.errorType) {
            this.addMetric({
                MetricName: 'ErrorsByType',
                Value: 1,
                Unit: 'Count',
                Dimensions: [
                    ...dimensions,
                    { Name: 'ErrorType', Value: metrics.errorType }
                ],
                Timestamp: new Date(metrics.timestamp)
            });
        }
        this.checkOperationAlerts(metrics);
    }
    trackUserActivity(metrics) {
        this.userActivityMetrics.push(metrics);
        const dimensions = [
            { Name: 'Operation', Value: metrics.operation },
            { Name: 'Endpoint', Value: metrics.endpoint }
        ];
        this.addMetric({
            MetricName: 'UserResponseTime',
            Value: metrics.responseTime,
            Unit: 'Milliseconds',
            Dimensions: dimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        this.addMetric({
            MetricName: 'UserActivity',
            Value: 1,
            Unit: 'Count',
            Dimensions: dimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        this.addMetric({
            MetricName: metrics.success ? 'UserSuccessCount' : 'UserErrorCount',
            Value: 1,
            Unit: 'Count',
            Dimensions: dimensions,
            Timestamp: new Date(metrics.timestamp)
        });
    }
    trackSystemHealth(metrics) {
        this.systemHealthMetrics.push(metrics);
        const baseDimensions = [
            { Name: 'Service', Value: 'SrujanaOnline' }
        ];
        if (metrics.cpuUsage !== undefined) {
            this.addMetric({
                MetricName: 'CPUUsage',
                Value: metrics.cpuUsage,
                Unit: 'Percent',
                Dimensions: baseDimensions,
                Timestamp: new Date(metrics.timestamp)
            });
        }
        if (metrics.memoryUsage !== undefined) {
            this.addMetric({
                MetricName: 'MemoryUsage',
                Value: metrics.memoryUsage,
                Unit: 'Percent',
                Dimensions: baseDimensions,
                Timestamp: new Date(metrics.timestamp)
            });
        }
        this.addMetric({
            MetricName: 'ActiveConnections',
            Value: metrics.activeConnections,
            Unit: 'Count',
            Dimensions: baseDimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        this.addMetric({
            MetricName: 'ErrorRate',
            Value: metrics.errorRate,
            Unit: 'Percent',
            Dimensions: baseDimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        this.addMetric({
            MetricName: 'AverageResponseTime',
            Value: metrics.averageResponseTime,
            Unit: 'Milliseconds',
            Dimensions: baseDimensions,
            Timestamp: new Date(metrics.timestamp)
        });
        this.checkSystemHealthAlerts(metrics);
    }
    trackFreeTierUsage(readCapacity = 0, writeCapacity = 0, storageBytes = 0) {
        this.updateFreeTierUsage(readCapacity, writeCapacity, storageBytes);
        const dimensions = [
            { Name: 'Service', Value: 'SrujanaOnline' },
            { Name: 'Tier', Value: 'Free' }
        ];
        const readUsagePercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimits.readCapacityUnits) * 100;
        this.addMetric({
            MetricName: 'FreeTierReadUsage',
            Value: readUsagePercent,
            Unit: 'Percent',
            Dimensions: dimensions,
            Timestamp: new Date()
        });
        const writeUsagePercent = (this.freeTierUsage.writeCapacityUnits / this.freeTierUsage.monthlyLimits.writeCapacityUnits) * 100;
        this.addMetric({
            MetricName: 'FreeTierWriteUsage',
            Value: writeUsagePercent,
            Unit: 'Percent',
            Dimensions: dimensions,
            Timestamp: new Date()
        });
        const storageUsagePercent = (this.freeTierUsage.storageBytes / this.freeTierUsage.monthlyLimits.storageBytes) * 100;
        this.addMetric({
            MetricName: 'FreeTierStorageUsage',
            Value: storageUsagePercent,
            Unit: 'Percent',
            Dimensions: dimensions,
            Timestamp: new Date()
        });
        this.checkFreeTierAlerts();
    }
    getAnalytics(timeRange = 3600000) {
        const now = Date.now();
        const startTime = now - timeRange;
        const recentOperations = this.operationMetrics.filter(m => m.timestamp >= startTime);
        const recentUserActivity = this.userActivityMetrics.filter(m => m.timestamp >= startTime);
        const recentSystemHealth = this.systemHealthMetrics.filter(m => m.timestamp >= startTime);
        const operationAnalytics = this.calculateOperationAnalytics(recentOperations);
        const userActivityAnalytics = this.calculateUserActivityAnalytics(recentUserActivity);
        const systemHealthAnalytics = this.calculateSystemHealthAnalytics(recentSystemHealth);
        const freeTierAnalytics = this.getFreeTierAnalytics();
        const alerts = this.getRecentAlerts();
        return {
            operations: operationAnalytics,
            userActivity: userActivityAnalytics,
            systemHealth: systemHealthAnalytics,
            freeTier: freeTierAnalytics,
            alerts
        };
    }
    addMetric(metric) {
        this.metricsBuffer.push(metric);
        if (this.metricsBuffer.length >= this.BUFFER_SIZE) {
            this.flushMetrics();
        }
    }
    async flushMetrics() {
        if (this.metricsBuffer.length === 0)
            return;
        try {
            const command = new client_cloudwatch_1.PutMetricDataCommand({
                Namespace: this.METRICS_NAMESPACE,
                MetricData: this.metricsBuffer.splice(0, this.BUFFER_SIZE)
            });
            await this.cloudWatchClient.send(command);
        }
        catch (error) {
            console.error('Failed to flush metrics to CloudWatch:', error);
        }
    }
    startMetricsFlushTimer() {
        setInterval(() => {
            this.flushMetrics();
        }, this.FLUSH_INTERVAL);
    }
    startCleanupTimer() {
        setInterval(() => {
            const cutoff = Date.now() - this.METRICS_RETENTION;
            this.operationMetrics = this.operationMetrics.filter(m => m.timestamp >= cutoff);
            this.userActivityMetrics = this.userActivityMetrics.filter(m => m.timestamp >= cutoff);
            this.systemHealthMetrics = this.systemHealthMetrics.filter(m => m.timestamp >= cutoff);
        }, 3600000);
    }
    updateFreeTierUsage(readCapacity, writeCapacity, storageBytes = 0) {
        const now = Date.now();
        const monthsSinceReset = (now - this.freeTierUsage.lastReset) / (30 * 24 * 60 * 60 * 1000);
        if (monthsSinceReset >= 1) {
            this.freeTierUsage.readCapacityUnits = 0;
            this.freeTierUsage.writeCapacityUnits = 0;
            this.freeTierUsage.storageBytes = 0;
            this.freeTierUsage.lastReset = now;
        }
        this.freeTierUsage.readCapacityUnits += readCapacity;
        this.freeTierUsage.writeCapacityUnits += writeCapacity;
        this.freeTierUsage.storageBytes = Math.max(this.freeTierUsage.storageBytes, storageBytes);
    }
    checkOperationAlerts(metrics) {
        if (metrics.executionTime > this.alertThresholds.responseTimeThreshold) {
            this.triggerAlert('HIGH_RESPONSE_TIME', {
                operation: metrics.operation,
                executionTime: metrics.executionTime,
                threshold: this.alertThresholds.responseTimeThreshold
            });
        }
        const recentOps = this.operationMetrics.filter(m => m.operation === metrics.operation &&
            Date.now() - m.timestamp < 300000);
        if (recentOps.length >= 10) {
            const errorRate = (recentOps.filter(m => !m.success).length / recentOps.length) * 100;
            if (errorRate > this.alertThresholds.errorRateThreshold) {
                this.triggerAlert('HIGH_ERROR_RATE', {
                    operation: metrics.operation,
                    errorRate,
                    threshold: this.alertThresholds.errorRateThreshold
                });
            }
        }
    }
    checkSystemHealthAlerts(metrics) {
        if (metrics.errorRate > this.alertThresholds.errorRateThreshold) {
            this.triggerAlert('SYSTEM_HIGH_ERROR_RATE', {
                errorRate: metrics.errorRate,
                threshold: this.alertThresholds.errorRateThreshold
            });
        }
        if (metrics.averageResponseTime > this.alertThresholds.responseTimeThreshold) {
            this.triggerAlert('SYSTEM_HIGH_RESPONSE_TIME', {
                responseTime: metrics.averageResponseTime,
                threshold: this.alertThresholds.responseTimeThreshold
            });
        }
    }
    checkFreeTierAlerts() {
        const readUsagePercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimits.readCapacityUnits) * 100;
        const writeUsagePercent = (this.freeTierUsage.writeCapacityUnits / this.freeTierUsage.monthlyLimits.writeCapacityUnits) * 100;
        const storageUsagePercent = (this.freeTierUsage.storageBytes / this.freeTierUsage.monthlyLimits.storageBytes) * 100;
        if (readUsagePercent > this.alertThresholds.freeTierUsageThreshold) {
            this.triggerAlert('FREE_TIER_READ_LIMIT', {
                usage: readUsagePercent,
                threshold: this.alertThresholds.freeTierUsageThreshold
            });
        }
        if (writeUsagePercent > this.alertThresholds.freeTierUsageThreshold) {
            this.triggerAlert('FREE_TIER_WRITE_LIMIT', {
                usage: writeUsagePercent,
                threshold: this.alertThresholds.freeTierUsageThreshold
            });
        }
        if (storageUsagePercent > this.alertThresholds.freeTierUsageThreshold) {
            this.triggerAlert('FREE_TIER_STORAGE_LIMIT', {
                usage: storageUsagePercent,
                threshold: this.alertThresholds.freeTierUsageThreshold
            });
        }
    }
    triggerAlert(alertType, data) {
        const alert = {
            type: alertType,
            data,
            timestamp: Date.now(),
            severity: this.getAlertSeverity(alertType)
        };
        console.warn(`ALERT [${alert.severity}]: ${alertType}`, data);
    }
    getAlertSeverity(alertType) {
        switch (alertType) {
            case 'FREE_TIER_READ_LIMIT':
            case 'FREE_TIER_WRITE_LIMIT':
            case 'FREE_TIER_STORAGE_LIMIT':
                return 'high';
            case 'HIGH_ERROR_RATE':
            case 'SYSTEM_HIGH_ERROR_RATE':
                return 'critical';
            case 'HIGH_RESPONSE_TIME':
            case 'SYSTEM_HIGH_RESPONSE_TIME':
                return 'medium';
            default:
                return 'medium';
        }
    }
    calculateOperationAnalytics(operations) {
        if (operations.length === 0) {
            return {
                totalOperations: 0,
                successRate: 0,
                averageResponseTime: 0,
                operationBreakdown: {},
                errorBreakdown: {}
            };
        }
        const successfulOps = operations.filter(op => op.success);
        const successRate = (successfulOps.length / operations.length) * 100;
        const averageResponseTime = operations.reduce((sum, op) => sum + op.executionTime, 0) / operations.length;
        const operationBreakdown = {};
        operations.forEach(op => {
            operationBreakdown[op.operation] = (operationBreakdown[op.operation] || 0) + 1;
        });
        const errorBreakdown = {};
        operations.filter(op => !op.success && op.errorType).forEach(op => {
            errorBreakdown[op.errorType] = (errorBreakdown[op.errorType] || 0) + 1;
        });
        return {
            totalOperations: operations.length,
            successRate: Math.round(successRate * 100) / 100,
            averageResponseTime: Math.round(averageResponseTime),
            operationBreakdown,
            errorBreakdown
        };
    }
    calculateUserActivityAnalytics(activities) {
        if (activities.length === 0) {
            return {
                totalActivities: 0,
                uniqueUsers: 0,
                averageResponseTime: 0,
                endpointBreakdown: {}
            };
        }
        const uniqueUsers = new Set(activities.map(a => a.userId).filter(Boolean)).size;
        const averageResponseTime = activities.reduce((sum, a) => sum + a.responseTime, 0) / activities.length;
        const endpointBreakdown = {};
        activities.forEach(a => {
            endpointBreakdown[a.endpoint] = (endpointBreakdown[a.endpoint] || 0) + 1;
        });
        return {
            totalActivities: activities.length,
            uniqueUsers,
            averageResponseTime: Math.round(averageResponseTime),
            endpointBreakdown
        };
    }
    calculateSystemHealthAnalytics(healthMetrics) {
        if (healthMetrics.length === 0) {
            return {
                averageErrorRate: 0,
                averageResponseTime: 0,
                averageActiveConnections: 0
            };
        }
        const averageErrorRate = healthMetrics.reduce((sum, h) => sum + h.errorRate, 0) / healthMetrics.length;
        const averageResponseTime = healthMetrics.reduce((sum, h) => sum + h.averageResponseTime, 0) / healthMetrics.length;
        const averageActiveConnections = healthMetrics.reduce((sum, h) => sum + h.activeConnections, 0) / healthMetrics.length;
        return {
            averageErrorRate: Math.round(averageErrorRate * 100) / 100,
            averageResponseTime: Math.round(averageResponseTime),
            averageActiveConnections: Math.round(averageActiveConnections)
        };
    }
    getFreeTierAnalytics() {
        const readUsagePercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimits.readCapacityUnits) * 100;
        const writeUsagePercent = (this.freeTierUsage.writeCapacityUnits / this.freeTierUsage.monthlyLimits.writeCapacityUnits) * 100;
        const storageUsagePercent = (this.freeTierUsage.storageBytes / this.freeTierUsage.monthlyLimits.storageBytes) * 100;
        return {
            readCapacityUsage: Math.round(readUsagePercent * 100) / 100,
            writeCapacityUsage: Math.round(writeUsagePercent * 100) / 100,
            storageUsage: Math.round(storageUsagePercent * 100) / 100,
            daysRemainingInMonth: Math.max(0, 30 - Math.floor((Date.now() - this.freeTierUsage.lastReset) / (24 * 60 * 60 * 1000)))
        };
    }
    getRecentAlerts() {
        return [];
    }
    updateAlertThresholds(thresholds) {
        this.alertThresholds = { ...this.alertThresholds, ...thresholds };
    }
    getAlertThresholds() {
        return { ...this.alertThresholds };
    }
}
exports.DynamoDBMonitoringService = DynamoDBMonitoringService;
exports.dynamoDBMonitoringService = new DynamoDBMonitoringService();
exports.default = exports.dynamoDBMonitoringService;
//# sourceMappingURL=DynamoDBMonitoringService.js.map