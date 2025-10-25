"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trackError = exports.errorTracker = void 0;
const client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
const client_sns_1 = require("@aws-sdk/client-sns");
const logger_1 = require("./logger");
class ErrorTracker {
    constructor() {
        this.cloudWatchClient = null;
        this.snsClient = null;
        this.errorBuffer = [];
        this.lastAlertTime = new Map();
        this.alertCooldownMinutes = 15;
        this.enabled =
            process.env.NODE_ENV !== 'development' &&
                !!process.env.AWS_LAMBDA_FUNCTION_NAME;
        this.alertThresholds = {
            errorRate: parseFloat(process.env.ERROR_RATE_THRESHOLD || '5'),
            criticalErrorCount: parseInt(process.env.CRITICAL_ERROR_THRESHOLD || '10'),
            responseTimeThreshold: parseInt(process.env.RESPONSE_TIME_THRESHOLD || '5000'),
            memoryThreshold: parseFloat(process.env.MEMORY_THRESHOLD || '80'),
            timeWindow: parseInt(process.env.ALERT_TIME_WINDOW || '15'),
        };
        if (this.enabled) {
            const region = process.env.AWS_REGION || 'ap-south-1';
            this.cloudWatchClient = new client_cloudwatch_1.CloudWatchClient({ region });
            if (process.env.SNS_ALERT_TOPIC_ARN) {
                this.snsClient = new client_sns_1.SNSClient({ region });
            }
        }
    }
    static getInstance() {
        if (!ErrorTracker.instance) {
            ErrorTracker.instance = new ErrorTracker();
        }
        return ErrorTracker.instance;
    }
    async trackError(error, context = {}) {
        const severity = this.determineSeverity(error, context);
        const errorMetrics = {
            errorType: error.name || 'UnknownError',
            errorMessage: error.message,
            stack: error.stack,
            timestamp: new Date(),
            severity,
            environment: process.env.NODE_ENV || 'development',
            functionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
            memoryUsed: process.memoryUsage().heapUsed / 1024 / 1024,
            ...context,
        };
        this.errorBuffer.push(errorMetrics);
        if (this.errorBuffer.length > 100) {
            this.errorBuffer = this.errorBuffer.slice(-50);
        }
        (0, logger_1.logError)('Error tracked', error, {
            severity,
            endpoint: context.endpoint,
            method: context.method,
            statusCode: context.statusCode,
            userId: context.userId,
            requestId: context.requestId,
        });
        await this.sendErrorMetrics(errorMetrics);
        await this.checkAlertThresholds();
    }
    determineSeverity(error, context) {
        if (error.name === 'DynamoDBServiceException' ||
            error.name === 'ResourceNotFoundException' ||
            error.message.includes('ECONNREFUSED') ||
            error.message.includes('timeout') ||
            context.statusCode === 500) {
            return 'CRITICAL';
        }
        if (error.name === 'JsonWebTokenError' ||
            error.name === 'TokenExpiredError' ||
            context.statusCode === 401 ||
            context.statusCode === 403 ||
            context.endpoint?.includes('/auth')) {
            return 'HIGH';
        }
        if (error.name === 'ValidationError' ||
            error.name === 'CastError' ||
            context.statusCode === 400 ||
            context.statusCode === 404) {
            return 'MEDIUM';
        }
        return 'LOW';
    }
    async sendErrorMetrics(errorMetrics) {
        if (!this.cloudWatchClient || !this.enabled) {
            return;
        }
        try {
            const metricData = [
                {
                    MetricName: 'ErrorCount',
                    Value: 1,
                    Unit: client_cloudwatch_1.StandardUnit.Count,
                    Dimensions: [
                        { Name: 'Environment', Value: errorMetrics.environment },
                        { Name: 'ErrorType', Value: errorMetrics.errorType },
                        { Name: 'Severity', Value: errorMetrics.severity },
                    ],
                    Timestamp: errorMetrics.timestamp,
                },
                {
                    MetricName: 'ErrorRate',
                    Value: this.calculateErrorRate(),
                    Unit: client_cloudwatch_1.StandardUnit.Percent,
                    Dimensions: [
                        { Name: 'Environment', Value: errorMetrics.environment },
                        {
                            Name: 'FunctionName',
                            Value: errorMetrics.functionName || 'unknown',
                        },
                    ],
                    Timestamp: errorMetrics.timestamp,
                },
            ];
            if (errorMetrics.endpoint) {
                metricData.push({
                    MetricName: 'EndpointErrors',
                    Value: 1,
                    Unit: client_cloudwatch_1.StandardUnit.Count,
                    Dimensions: [
                        { Name: 'Environment', Value: errorMetrics.environment },
                        { Name: 'Endpoint', Value: errorMetrics.endpoint },
                        { Name: 'Method', Value: errorMetrics.method || 'unknown' },
                    ],
                    Timestamp: errorMetrics.timestamp,
                });
            }
            if (errorMetrics.memoryUsed) {
                metricData.push({
                    MetricName: 'ErrorMemoryUsage',
                    Value: errorMetrics.memoryUsed,
                    Unit: client_cloudwatch_1.StandardUnit.None,
                    Dimensions: [
                        { Name: 'Environment', Value: errorMetrics.environment },
                        { Name: 'ErrorType', Value: errorMetrics.errorType },
                    ],
                    Timestamp: errorMetrics.timestamp,
                });
            }
            const command = new client_cloudwatch_1.PutMetricDataCommand({
                Namespace: 'SrujanaOnline/Errors',
                MetricData: metricData,
            });
            await this.cloudWatchClient.send(command);
        }
        catch (error) {
            (0, logger_1.logError)('Failed to send error metrics to CloudWatch', error);
        }
    }
    calculateErrorRate() {
        const now = new Date();
        const timeWindow = this.alertThresholds.timeWindow * 60 * 1000;
        const recentErrors = this.errorBuffer.filter(error => now.getTime() - error.timestamp.getTime() < timeWindow);
        const totalRequests = Math.max(recentErrors.length * 10, 100);
        return (recentErrors.length / totalRequests) * 100;
    }
    async checkAlertThresholds() {
        const now = new Date();
        const timeWindow = this.alertThresholds.timeWindow * 60 * 1000;
        const recentErrors = this.errorBuffer.filter(error => now.getTime() - error.timestamp.getTime() < timeWindow);
        const criticalErrors = recentErrors.filter(error => error.severity === 'CRITICAL');
        if (criticalErrors.length >= this.alertThresholds.criticalErrorCount) {
            await this.sendAlert('CRITICAL_ERROR_THRESHOLD', {
                count: criticalErrors.length,
                threshold: this.alertThresholds.criticalErrorCount,
                timeWindow: this.alertThresholds.timeWindow,
                errors: criticalErrors.slice(0, 5),
            });
        }
        const errorRate = this.calculateErrorRate();
        if (errorRate >= this.alertThresholds.errorRate) {
            await this.sendAlert('HIGH_ERROR_RATE', {
                currentRate: errorRate,
                threshold: this.alertThresholds.errorRate,
                timeWindow: this.alertThresholds.timeWindow,
                errorCount: recentErrors.length,
            });
        }
        const errorTypeCounts = recentErrors.reduce((acc, error) => {
            acc[error.errorType] = (acc[error.errorType] || 0) + 1;
            return acc;
        }, {});
        for (const [errorType, count] of Object.entries(errorTypeCounts)) {
            if (count >= 5) {
                await this.sendAlert('REPEATED_ERROR', {
                    errorType,
                    count,
                    timeWindow: this.alertThresholds.timeWindow,
                    recentOccurrences: recentErrors
                        .filter(e => e.errorType === errorType)
                        .slice(0, 3),
                });
            }
        }
    }
    async sendAlert(alertType, data) {
        const alertKey = `${alertType}_${JSON.stringify(data).substring(0, 50)}`;
        const lastAlert = this.lastAlertTime.get(alertKey);
        const now = new Date();
        if (lastAlert &&
            now.getTime() - lastAlert.getTime() <
                this.alertCooldownMinutes * 60 * 1000) {
            return;
        }
        this.lastAlertTime.set(alertKey, now);
        const alertMessage = this.formatAlertMessage(alertType, data);
        (0, logger_1.logWarn)(`Alert triggered: ${alertType}`, {
            alertType,
            data,
            environment: process.env.NODE_ENV,
        });
        if (this.snsClient && process.env.SNS_ALERT_TOPIC_ARN) {
            try {
                const command = new client_sns_1.PublishCommand({
                    TopicArn: process.env.SNS_ALERT_TOPIC_ARN,
                    Subject: `Srujana Online Alert: ${alertType}`,
                    Message: alertMessage,
                });
                await this.snsClient.send(command);
                (0, logger_1.logInfo)('Alert sent via SNS', { alertType });
            }
            catch (error) {
                (0, logger_1.logError)('Failed to send SNS alert', error, { alertType });
            }
        }
    }
    formatAlertMessage(alertType, data) {
        const environment = process.env.NODE_ENV || 'development';
        const functionName = process.env.AWS_LAMBDA_FUNCTION_NAME || 'local';
        const timestamp = new Date().toISOString();
        let message = `🚨 Srujana Online Alert\n\n`;
        message += `Environment: ${environment}\n`;
        message += `Function: ${functionName}\n`;
        message += `Time: ${timestamp}\n`;
        message += `Alert Type: ${alertType}\n\n`;
        switch (alertType) {
            case 'CRITICAL_ERROR_THRESHOLD':
                message += `Critical Error Threshold Exceeded!\n`;
                message += `Count: ${data.count} errors in ${data.timeWindow} minutes\n`;
                message += `Threshold: ${data.threshold}\n\n`;
                message += `Recent Critical Errors:\n`;
                data.errors.forEach((error, index) => {
                    message += `${index + 1}. ${error.errorType}: ${error.errorMessage}\n`;
                });
                break;
            case 'HIGH_ERROR_RATE':
                message += `High Error Rate Detected!\n`;
                message += `Current Rate: ${data.currentRate.toFixed(2)}%\n`;
                message += `Threshold: ${data.threshold}%\n`;
                message += `Error Count: ${data.errorCount} in ${data.timeWindow} minutes\n`;
                break;
            case 'REPEATED_ERROR':
                message += `Repeated Error Pattern Detected!\n`;
                message += `Error Type: ${data.errorType}\n`;
                message += `Occurrences: ${data.count} in ${data.timeWindow} minutes\n\n`;
                message += `Recent Occurrences:\n`;
                data.recentOccurrences.forEach((error, index) => {
                    message += `${index + 1}. ${error.timestamp.toISOString()}: ${error.errorMessage}\n`;
                });
                break;
            default:
                message += `Alert Data: ${JSON.stringify(data, null, 2)}\n`;
        }
        return message;
    }
    getErrorStatistics(timeWindowMinutes = 60) {
        const now = new Date();
        const timeWindow = timeWindowMinutes * 60 * 1000;
        const recentErrors = this.errorBuffer.filter(error => now.getTime() - error.timestamp.getTime() < timeWindow);
        const errorsByType = recentErrors.reduce((acc, error) => {
            acc[error.errorType] = (acc[error.errorType] || 0) + 1;
            return acc;
        }, {});
        const errorsBySeverity = recentErrors.reduce((acc, error) => {
            acc[error.severity] = (acc[error.severity] || 0) + 1;
            return acc;
        }, {});
        return {
            totalErrors: recentErrors.length,
            errorsByType,
            errorsBySeverity,
            errorRate: this.calculateErrorRate(),
            topErrors: recentErrors
                .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
                .slice(0, 10),
        };
    }
    clearErrorBuffer() {
        this.errorBuffer = [];
        this.lastAlertTime.clear();
    }
    updateAlertThresholds(thresholds) {
        this.alertThresholds = { ...this.alertThresholds, ...thresholds };
        (0, logger_1.logInfo)('Alert thresholds updated', { thresholds: this.alertThresholds });
    }
    getConfiguration() {
        return {
            enabled: this.enabled,
            alertThresholds: this.alertThresholds,
            alertCooldownMinutes: this.alertCooldownMinutes,
            bufferSize: this.errorBuffer.length,
        };
    }
}
exports.errorTracker = ErrorTracker.getInstance();
const trackError = async (error, context) => exports.errorTracker.trackError(error, context);
exports.trackError = trackError;
exports.default = exports.errorTracker;
//# sourceMappingURL=errorTracker.js.map