"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logSecurityEvent = exports.logColdStart = exports.logDatabaseOperation = exports.logRequest = exports.logDebug = exports.logInfo = exports.logWarn = exports.logError = exports.logger = exports.LogLevel = void 0;
const client_cloudwatch_logs_1 = require("@aws-sdk/client-cloudwatch-logs");
var LogLevel;
(function (LogLevel) {
    LogLevel["ERROR"] = "ERROR";
    LogLevel["WARN"] = "WARN";
    LogLevel["INFO"] = "INFO";
    LogLevel["DEBUG"] = "DEBUG";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
class Logger {
    constructor() {
        this.cloudWatchClient = null;
        this.logBuffer = [];
        this.isInitialized = false;
        const environment = process.env.NODE_ENV || 'development';
        const functionName = process.env.AWS_LAMBDA_FUNCTION_NAME || 'local-development';
        this.config = {
            logGroupName: `/aws/lambda/srujana-online-${environment}`,
            logStreamName: `${new Date().toISOString().split('T')[0]}/${functionName}/${Date.now()}`,
            region: process.env.AWS_REGION || 'ap-south-1',
            retentionDays: environment === 'production' ? 30 : 14,
            enabled: environment !== 'development' && !!process.env.AWS_LAMBDA_FUNCTION_NAME,
        };
        if (this.config.enabled) {
            this.cloudWatchClient = new client_cloudwatch_logs_1.CloudWatchLogsClient({
                region: this.config.region,
            });
            this.initializeCloudWatch().catch(error => {
                console.error('Failed to initialize CloudWatch logging:', error);
            });
        }
    }
    static getInstance() {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }
    async initializeCloudWatch() {
        if (!this.cloudWatchClient || this.isInitialized) {
            return;
        }
        try {
            const describeCommand = new client_cloudwatch_logs_1.DescribeLogGroupsCommand({
                logGroupNamePrefix: this.config.logGroupName,
            });
            const response = await this.cloudWatchClient.send(describeCommand);
            const logGroupExists = response.logGroups?.some(group => group.logGroupName === this.config.logGroupName);
            if (!logGroupExists) {
                const createGroupCommand = new client_cloudwatch_logs_1.CreateLogGroupCommand({
                    logGroupName: this.config.logGroupName,
                });
                await this.cloudWatchClient.send(createGroupCommand);
                const retentionCommand = new client_cloudwatch_logs_1.PutRetentionPolicyCommand({
                    logGroupName: this.config.logGroupName,
                    retentionInDays: this.config.retentionDays,
                });
                await this.cloudWatchClient.send(retentionCommand);
            }
            const createStreamCommand = new client_cloudwatch_logs_1.CreateLogStreamCommand({
                logGroupName: this.config.logGroupName,
                logStreamName: this.config.logStreamName,
            });
            await this.cloudWatchClient.send(createStreamCommand);
            this.isInitialized = true;
        }
        catch (error) {
            console.error('CloudWatch initialization error:', error);
        }
    }
    createLogEntry(level, message, metadata) {
        return {
            timestamp: new Date().toISOString(),
            level,
            message,
            environment: process.env.NODE_ENV || 'development',
            functionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
            functionVersion: process.env.AWS_LAMBDA_FUNCTION_VERSION,
            memoryUsed: process.memoryUsage().heapUsed / 1024 / 1024,
            ...metadata,
        };
    }
    error(message, error, metadata) {
        const logEntry = this.createLogEntry(LogLevel.ERROR, message, {
            ...metadata,
            error: error
                ? {
                    name: error.name,
                    message: error.message,
                    stack: error.stack,
                }
                : undefined,
        });
        this.writeLog(logEntry);
    }
    warn(message, metadata) {
        const logEntry = this.createLogEntry(LogLevel.WARN, message, metadata);
        this.writeLog(logEntry);
    }
    info(message, metadata) {
        const logEntry = this.createLogEntry(LogLevel.INFO, message, metadata);
        this.writeLog(logEntry);
    }
    debug(message, metadata) {
        if (process.env.NODE_ENV === 'development') {
            const logEntry = this.createLogEntry(LogLevel.DEBUG, message, metadata);
            this.writeLog(logEntry);
        }
    }
    logRequest(method, endpoint, statusCode, duration, requestId, userId, metadata) {
        const level = statusCode >= 400 ? LogLevel.ERROR : LogLevel.INFO;
        const message = `${method} ${endpoint} - ${statusCode} (${duration}ms)`;
        const logEntry = this.createLogEntry(level, message, {
            requestId,
            userId,
            endpoint,
            method,
            statusCode,
            duration,
            ...metadata,
        });
        this.writeLog(logEntry);
    }
    logDatabaseOperation(operation, collection, duration, success, metadata) {
        const level = success ? LogLevel.INFO : LogLevel.ERROR;
        const message = `Database ${operation} on ${collection} - ${success ? 'SUCCESS' : 'FAILED'} (${duration}ms)`;
        const logEntry = this.createLogEntry(level, message, {
            operation,
            collection,
            duration,
            success,
            ...metadata,
        });
        this.writeLog(logEntry);
    }
    logColdStart(initDuration, metadata) {
        const logEntry = this.createLogEntry(LogLevel.INFO, `Lambda cold start completed (${initDuration}ms)`, {
            coldStart: true,
            initDuration,
            ...metadata,
        });
        this.writeLog(logEntry);
    }
    logSecurityEvent(event, severity, metadata) {
        const level = severity === 'CRITICAL' || severity === 'HIGH'
            ? LogLevel.ERROR
            : LogLevel.WARN;
        const message = `Security Event: ${event} (Severity: ${severity})`;
        const logEntry = this.createLogEntry(level, message, {
            securityEvent: event,
            severity,
            ...metadata,
        });
        this.writeLog(logEntry);
    }
    writeLog(logEntry) {
        const consoleMessage = `[${logEntry.timestamp}] ${logEntry.level}: ${logEntry.message}`;
        switch (logEntry.level) {
            case LogLevel.ERROR:
                console.error(consoleMessage, logEntry.error || '');
                break;
            case LogLevel.WARN:
                console.warn(consoleMessage);
                break;
            case LogLevel.DEBUG:
                console.debug(consoleMessage);
                break;
            default:
                console.log(consoleMessage);
        }
        if (this.config.enabled) {
            this.logBuffer.push(logEntry);
            if (this.logBuffer.length >= 10 || logEntry.level === LogLevel.ERROR) {
                this.flushLogs().catch(error => {
                    console.error('Failed to flush logs to CloudWatch:', error);
                });
            }
        }
    }
    async flushLogs() {
        if (!this.cloudWatchClient ||
            !this.isInitialized ||
            this.logBuffer.length === 0) {
            return;
        }
        try {
            const logEvents = this.logBuffer.map(entry => ({
                timestamp: new Date(entry.timestamp).getTime(),
                message: JSON.stringify(entry),
            }));
            const command = new client_cloudwatch_logs_1.PutLogEventsCommand({
                logGroupName: this.config.logGroupName,
                logStreamName: this.config.logStreamName,
                logEvents,
                sequenceToken: this.sequenceToken,
            });
            const response = await this.cloudWatchClient.send(command);
            this.sequenceToken = response.nextSequenceToken;
            this.logBuffer = [];
        }
        catch (error) {
            console.error('Error flushing logs to CloudWatch:', error);
        }
    }
    async flush() {
        if (this.logBuffer.length > 0) {
            await this.flushLogs();
        }
    }
    getConfig() {
        return { ...this.config };
    }
    setLogLevel(level) {
        console.log(`Log level set to: ${level}`);
    }
}
exports.logger = Logger.getInstance();
const logError = (message, error, metadata) => exports.logger.error(message, error, metadata);
exports.logError = logError;
const logWarn = (message, metadata) => exports.logger.warn(message, metadata);
exports.logWarn = logWarn;
const logInfo = (message, metadata) => exports.logger.info(message, metadata);
exports.logInfo = logInfo;
const logDebug = (message, metadata) => exports.logger.debug(message, metadata);
exports.logDebug = logDebug;
const logRequest = (method, endpoint, statusCode, duration, requestId, userId, metadata) => exports.logger.logRequest(method, endpoint, statusCode, duration, requestId, userId, metadata);
exports.logRequest = logRequest;
const logDatabaseOperation = (operation, collection, duration, success, metadata) => exports.logger.logDatabaseOperation(operation, collection, duration, success, metadata);
exports.logDatabaseOperation = logDatabaseOperation;
const logColdStart = (initDuration, metadata) => exports.logger.logColdStart(initDuration, metadata);
exports.logColdStart = logColdStart;
const logSecurityEvent = (event, severity, metadata) => exports.logger.logSecurityEvent(event, severity, metadata);
exports.logSecurityEvent = logSecurityEvent;
exports.default = exports.logger;
//# sourceMappingURL=logger.js.map