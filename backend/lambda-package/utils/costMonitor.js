"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.costMonitor = void 0;
const client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
const logger_1 = require("./logger");
class CostMonitor {
    constructor() {
        this.cloudWatchClient = null;
        this.costMetrics = [];
        this.enabled =
            process.env.NODE_ENV !== 'development' &&
                !!process.env.AWS_LAMBDA_FUNCTION_NAME;
        this.thresholds = {
            dailyBudget: parseFloat(process.env.DAILY_BUDGET || '10'),
            monthlyBudget: parseFloat(process.env.MONTHLY_BUDGET || '300'),
            lambdaInvocationLimit: parseInt(process.env.LAMBDA_INVOCATION_LIMIT || '100000'),
            apiRequestLimit: parseInt(process.env.API_REQUEST_LIMIT || '50000'),
            s3OperationLimit: parseInt(process.env.S3_OPERATION_LIMIT || '10000'),
        };
        if (this.enabled) {
            this.cloudWatchClient = new client_cloudwatch_1.CloudWatchClient({
                region: process.env.AWS_REGION || 'ap-south-1',
            });
        }
    }
    static getInstance() {
        if (!CostMonitor.instance) {
            CostMonitor.instance = new CostMonitor();
        }
        return CostMonitor.instance;
    }
    async trackLambdaInvocation(duration, memoryUsed) {
        if (!this.enabled)
            return;
        try {
            const memoryMB = memoryUsed;
            const durationSeconds = duration / 1000;
            const gbSeconds = (memoryMB / 1024) * durationSeconds;
            const costPerGBSecond = 0.0000166667;
            const costPerRequest = 0.0000002;
            const estimatedCost = gbSeconds * costPerGBSecond + costPerRequest;
            await this.sendCostMetrics('LambdaInvocationCost', estimatedCost, client_cloudwatch_1.StandardUnit.None);
            await this.sendCostMetrics('LambdaDuration', duration, client_cloudwatch_1.StandardUnit.Milliseconds);
            await this.sendCostMetrics('LambdaMemoryUsage', memoryUsed, client_cloudwatch_1.StandardUnit.Bytes);
            this.updateLocalMetrics({
                lambdaInvocations: 1,
                lambdaDuration: duration,
                estimatedCost,
            });
        }
        catch (error) {
            (0, logger_1.logWarn)('Failed to track Lambda invocation cost', {
                error: error.message,
            });
        }
    }
    async trackApiRequest() {
        if (!this.enabled)
            return;
        try {
            const costPerRequest = 0.0000035;
            await this.sendCostMetrics('ApiGatewayRequestCost', costPerRequest, client_cloudwatch_1.StandardUnit.None);
            await this.sendCostMetrics('ApiGatewayRequests', 1, client_cloudwatch_1.StandardUnit.Count);
            this.updateLocalMetrics({
                apiGatewayRequests: 1,
                estimatedCost: costPerRequest,
            });
        }
        catch (error) {
            (0, logger_1.logWarn)('Failed to track API Gateway request cost', {
                error: error.message,
            });
        }
    }
    async trackS3Operation(operation, sizeBytes) {
        if (!this.enabled)
            return;
        try {
            let cost = 0;
            switch (operation) {
                case 'PUT':
                    cost = 0.000005;
                    break;
                case 'GET':
                    cost = 0.0000004;
                    break;
                case 'DELETE':
                    cost = 0;
                    break;
            }
            if (sizeBytes && operation === 'PUT') {
                const sizeGB = sizeBytes / (1024 * 1024 * 1024);
                const storageCostPerGBMonth = 0.023;
                const dailyStorageCost = (sizeGB * storageCostPerGBMonth) / 30;
                cost += dailyStorageCost;
            }
            await this.sendCostMetrics('S3OperationCost', cost, client_cloudwatch_1.StandardUnit.None);
            await this.sendCostMetrics('S3Operations', 1, client_cloudwatch_1.StandardUnit.Count);
            this.updateLocalMetrics({
                s3Operations: 1,
                estimatedCost: cost,
            });
        }
        catch (error) {
            (0, logger_1.logWarn)('Failed to track S3 operation cost', {
                error: error.message,
            });
        }
    }
    async trackCloudWatchLogs(logSizeBytes) {
        if (!this.enabled)
            return;
        try {
            const sizeGB = logSizeBytes / (1024 * 1024 * 1024);
            const costPerGB = 0.5;
            const cost = sizeGB * costPerGB;
            await this.sendCostMetrics('CloudWatchLogsCost', cost, client_cloudwatch_1.StandardUnit.None);
            await this.sendCostMetrics('CloudWatchLogsSize', logSizeBytes, client_cloudwatch_1.StandardUnit.Bytes);
            this.updateLocalMetrics({
                cloudWatchLogs: logSizeBytes,
                estimatedCost: cost,
            });
        }
        catch (error) {
            (0, logger_1.logWarn)('Failed to track CloudWatch Logs cost', {
                error: error.message,
            });
        }
    }
    async sendCostMetrics(metricName, value, unit) {
        if (!this.cloudWatchClient)
            return;
        try {
            const command = new client_cloudwatch_1.PutMetricDataCommand({
                Namespace: 'SrujanaOnline/Costs',
                MetricData: [
                    {
                        MetricName: metricName,
                        Value: value,
                        Unit: unit,
                        Dimensions: [
                            {
                                Name: 'Environment',
                                Value: process.env.NODE_ENV || 'development',
                            },
                            {
                                Name: 'Service',
                                Value: 'Backend',
                            },
                        ],
                        Timestamp: new Date(),
                    },
                ],
            });
            await this.cloudWatchClient.send(command);
        }
        catch (error) {
            (0, logger_1.logWarn)(`Failed to send cost metric ${metricName}`, {
                error: error.message,
            });
        }
    }
    updateLocalMetrics(metrics) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        let todayMetrics = this.costMetrics.find(m => m.timestamp.getTime() === today.getTime());
        if (!todayMetrics) {
            todayMetrics = {
                lambdaInvocations: 0,
                lambdaDuration: 0,
                apiGatewayRequests: 0,
                s3Operations: 0,
                cloudWatchLogs: 0,
                estimatedCost: 0,
                timestamp: today,
            };
            this.costMetrics.push(todayMetrics);
        }
        if (metrics.lambdaInvocations)
            todayMetrics.lambdaInvocations += metrics.lambdaInvocations;
        if (metrics.lambdaDuration)
            todayMetrics.lambdaDuration += metrics.lambdaDuration;
        if (metrics.apiGatewayRequests)
            todayMetrics.apiGatewayRequests += metrics.apiGatewayRequests;
        if (metrics.s3Operations)
            todayMetrics.s3Operations += metrics.s3Operations;
        if (metrics.cloudWatchLogs)
            todayMetrics.cloudWatchLogs += metrics.cloudWatchLogs;
        if (metrics.estimatedCost)
            todayMetrics.estimatedCost += metrics.estimatedCost;
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        this.costMetrics = this.costMetrics.filter(m => m.timestamp >= thirtyDaysAgo);
        this.checkCostThresholds(todayMetrics);
    }
    checkCostThresholds(todayMetrics) {
        const warnings = [];
        if (todayMetrics.estimatedCost >= this.thresholds.dailyBudget) {
            warnings.push(`Daily budget exceeded: $${todayMetrics.estimatedCost.toFixed(4)} >= $${this.thresholds.dailyBudget}`);
        }
        if (todayMetrics.lambdaInvocations >= this.thresholds.lambdaInvocationLimit) {
            warnings.push(`Lambda invocation limit exceeded: ${todayMetrics.lambdaInvocations} >= ${this.thresholds.lambdaInvocationLimit}`);
        }
        if (todayMetrics.apiGatewayRequests >= this.thresholds.apiRequestLimit) {
            warnings.push(`API request limit exceeded: ${todayMetrics.apiGatewayRequests} >= ${this.thresholds.apiRequestLimit}`);
        }
        if (todayMetrics.s3Operations >= this.thresholds.s3OperationLimit) {
            warnings.push(`S3 operation limit exceeded: ${todayMetrics.s3Operations} >= ${this.thresholds.s3OperationLimit}`);
        }
        warnings.forEach(warning => {
            (0, logger_1.logWarn)('Cost threshold exceeded', { warning, todayMetrics });
        });
        const monthlySpend = this.getMonthlySpend();
        if (monthlySpend >= this.thresholds.monthlyBudget) {
            (0, logger_1.logWarn)('Monthly budget exceeded', {
                monthlySpend: `$${monthlySpend.toFixed(2)}`,
                budget: `$${this.thresholds.monthlyBudget}`,
                todayMetrics,
            });
        }
    }
    getMonthlySpend() {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        return this.costMetrics
            .filter(m => m.timestamp >= monthStart)
            .reduce((sum, m) => sum + m.estimatedCost, 0);
    }
    getCostStatistics(days = 7) {
        const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
        const recentMetrics = this.costMetrics.filter(m => m.timestamp >= cutoffDate);
        const totalCost = recentMetrics.reduce((sum, m) => sum + m.estimatedCost, 0);
        const dailyAverage = totalCost / Math.max(days, 1);
        const breakdown = {
            lambda: totalCost * 0.6,
            apiGateway: totalCost * 0.2,
            s3: totalCost * 0.15,
            cloudWatchLogs: totalCost * 0.05,
        };
        const usage = {
            lambdaInvocations: recentMetrics.reduce((sum, m) => sum + m.lambdaInvocations, 0),
            apiRequests: recentMetrics.reduce((sum, m) => sum + m.apiGatewayRequests, 0),
            s3Operations: recentMetrics.reduce((sum, m) => sum + m.s3Operations, 0),
        };
        const projectedMonthlyCost = dailyAverage * 30;
        return {
            totalCost,
            dailyAverage,
            breakdown,
            usage,
            projectedMonthlyCost,
        };
    }
    getCostOptimizationRecommendations() {
        const recommendations = [];
        const stats = this.getCostStatistics(30);
        if (stats.usage.lambdaInvocations > 1000000) {
            recommendations.push('Consider using provisioned concurrency for frequently accessed functions to reduce cold start costs');
        }
        if (stats.projectedMonthlyCost > this.thresholds.monthlyBudget * 0.8) {
            recommendations.push('Projected monthly cost is approaching budget limit - consider optimizing resource usage');
        }
        if (stats.breakdown.lambda > stats.totalCost * 0.7) {
            recommendations.push('Lambda costs are high - consider optimizing function memory allocation and execution time');
        }
        if (stats.breakdown.s3 > stats.totalCost * 0.3) {
            recommendations.push('S3 costs are high - consider using lifecycle policies to transition to cheaper storage classes');
        }
        if (stats.breakdown.cloudWatchLogs > stats.totalCost * 0.1) {
            recommendations.push('CloudWatch Logs costs are high - consider reducing log retention period or log verbosity');
        }
        return recommendations;
    }
    updateThresholds(newThresholds) {
        this.thresholds = { ...this.thresholds, ...newThresholds };
        (0, logger_1.logInfo)('Cost thresholds updated', { thresholds: this.thresholds });
    }
    getConfiguration() {
        return {
            enabled: this.enabled,
            thresholds: this.thresholds,
            metricsCount: this.costMetrics.length,
        };
    }
}
exports.costMonitor = CostMonitor.getInstance();
exports.default = exports.costMonitor;
//# sourceMappingURL=costMonitor.js.map