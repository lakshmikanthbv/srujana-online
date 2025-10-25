"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBErrorHandler = exports.DynamoDBUserError = exports.DynamoDBErrorHandler = void 0;
class DynamoDBErrorHandler {
    constructor() {
        this.errorMetrics = {
            errorCount: 0,
            errorsByType: {},
            errorsByOperation: {},
            lastError: new Date(),
            averageRecoveryTime: 0,
            successfulRecoveries: 0
        };
        this.errorLog = [];
        this.defaultRecoveryOptions = {
            maxRetries: 3,
            retryDelay: 1000,
            exponentialBackoff: true,
            fallbackStrategy: 'cache'
        };
    }
    async handleError(error, context, recoveryOptions = {}) {
        const startTime = Date.now();
        const options = { ...this.defaultRecoveryOptions, ...recoveryOptions };
        this.updateErrorMetrics(error, context);
        const userFriendlyError = this.convertToUserFriendlyError(error, context);
        const retryInfo = this.determineRetryStrategy(error, context, options);
        this.logError(error, context, userFriendlyError, startTime);
        let fallbackData = undefined;
        if (!retryInfo.shouldRetry && options.fallbackStrategy) {
            fallbackData = await this.getFallbackData(context, options.fallbackStrategy);
        }
        return {
            userFriendlyError,
            shouldRetry: retryInfo.shouldRetry,
            retryDelay: retryInfo.retryDelay,
            fallbackData
        };
    }
    async executeWithRetry(operation, context, recoveryOptions = {}) {
        const options = { ...this.defaultRecoveryOptions, ...recoveryOptions };
        let lastError = null;
        let attempt = 0;
        while (attempt <= options.maxRetries) {
            try {
                const result = await operation();
                if (attempt > 0) {
                    this.logSuccessfulRecovery(context, attempt);
                }
                return result;
            }
            catch (error) {
                lastError = error;
                attempt++;
                const errorHandling = await this.handleError(lastError, context, options);
                if (!errorHandling.shouldRetry || attempt > options.maxRetries) {
                    if (errorHandling.fallbackData !== undefined) {
                        console.warn(`Using fallback data for ${context.operation} after ${attempt} attempts`);
                        return errorHandling.fallbackData;
                    }
                    throw new DynamoDBUserError(errorHandling.userFriendlyError.message, errorHandling.userFriendlyError.code, errorHandling.userFriendlyError.severity, lastError);
                }
                if (errorHandling.retryDelay > 0) {
                    await this.sleep(errorHandling.retryDelay);
                }
            }
        }
        throw new DynamoDBUserError('Operation failed after maximum retry attempts', 'MAX_RETRIES_EXCEEDED', 'high', lastError || new Error('Unknown error'));
    }
    convertToUserFriendlyError(error, context) {
        const errorName = error.name || 'UnknownError';
        const errorMessage = error.message || 'An unknown error occurred';
        switch (errorName) {
            case 'ResourceNotFoundException':
                return {
                    message: this.getResourceNotFoundMessage(context),
                    code: 'RESOURCE_NOT_FOUND',
                    severity: 'medium',
                    userAction: 'Please try refreshing the page or contact support if the problem persists.',
                    technicalDetails: errorMessage,
                    recoverable: false
                };
            case 'ConditionalCheckFailedException':
                return {
                    message: this.getConditionalCheckMessage(context),
                    code: 'CONFLICT',
                    severity: 'medium',
                    userAction: 'The item may have been modified by another user. Please refresh and try again.',
                    technicalDetails: errorMessage,
                    recoverable: true
                };
            case 'ProvisionedThroughputExceededException':
                return {
                    message: 'The system is currently experiencing high traffic. Please try again in a moment.',
                    code: 'RATE_LIMIT',
                    severity: 'medium',
                    userAction: 'Please wait a few seconds and try again.',
                    technicalDetails: errorMessage,
                    recoverable: true
                };
            case 'ThrottlingException':
                return {
                    message: 'Too many requests. Please slow down and try again.',
                    code: 'THROTTLED',
                    severity: 'medium',
                    userAction: 'Please wait a moment before trying again.',
                    technicalDetails: errorMessage,
                    recoverable: true
                };
            case 'ValidationException':
                return {
                    message: this.getValidationMessage(context, errorMessage),
                    code: 'VALIDATION_ERROR',
                    severity: 'low',
                    userAction: 'Please check your input and try again.',
                    technicalDetails: errorMessage,
                    recoverable: false
                };
            case 'ItemCollectionSizeLimitExceededException':
                return {
                    message: 'Cannot add more items to this collection. The size limit has been reached.',
                    code: 'SIZE_LIMIT',
                    severity: 'high',
                    userAction: 'Please contact support to increase the limit.',
                    technicalDetails: errorMessage,
                    recoverable: false
                };
            case 'RequestLimitExceeded':
                return {
                    message: 'Too many requests. The system is temporarily overloaded.',
                    code: 'REQUEST_LIMIT',
                    severity: 'high',
                    userAction: 'Please try again later.',
                    technicalDetails: errorMessage,
                    recoverable: true
                };
            case 'InternalServerError':
                return {
                    message: 'An internal server error occurred. Our team has been notified.',
                    code: 'INTERNAL_ERROR',
                    severity: 'critical',
                    userAction: 'Please try again later or contact support if the problem persists.',
                    technicalDetails: errorMessage,
                    recoverable: true
                };
            case 'ServiceUnavailableException':
                return {
                    message: 'The service is temporarily unavailable. Please try again later.',
                    code: 'SERVICE_UNAVAILABLE',
                    severity: 'high',
                    userAction: 'Please try again in a few minutes.',
                    technicalDetails: errorMessage,
                    recoverable: true
                };
            case 'NetworkingError':
            case 'TimeoutError':
                return {
                    message: 'Network connection issue. Please check your internet connection.',
                    code: 'NETWORK_ERROR',
                    severity: 'medium',
                    userAction: 'Please check your internet connection and try again.',
                    technicalDetails: errorMessage,
                    recoverable: true
                };
            default:
                return {
                    message: 'An unexpected error occurred. Please try again or contact support.',
                    code: 'UNKNOWN_ERROR',
                    severity: 'medium',
                    userAction: 'Please try again or contact support if the problem persists.',
                    technicalDetails: `${errorName}: ${errorMessage}`,
                    recoverable: true
                };
        }
    }
    determineRetryStrategy(error, context, options) {
        const errorName = error.name || 'UnknownError';
        const nonRetryableErrors = [
            'ResourceNotFoundException',
            'ValidationException',
            'ItemCollectionSizeLimitExceededException',
            'ConditionalCheckFailedException'
        ];
        if (nonRetryableErrors.includes(errorName)) {
            return { shouldRetry: false, retryDelay: 0 };
        }
        let baseDelay = options.retryDelay;
        const shouldRetry = true;
        switch (errorName) {
            case 'ProvisionedThroughputExceededException':
            case 'ThrottlingException':
                baseDelay = Math.max(options.retryDelay, 2000);
                break;
            case 'RequestLimitExceeded':
                baseDelay = Math.max(options.retryDelay, 5000);
                break;
            case 'InternalServerError':
            case 'ServiceUnavailableException':
                baseDelay = Math.max(options.retryDelay, 3000);
                break;
            case 'NetworkingError':
            case 'TimeoutError':
                baseDelay = Math.max(options.retryDelay, 500);
                break;
            default:
                break;
        }
        if (options.exponentialBackoff) {
            const attempt = this.getAttemptCount(context);
            baseDelay = baseDelay * Math.pow(2, attempt - 1);
            baseDelay = Math.min(baseDelay, 30000);
        }
        const jitter = Math.random() * 0.3 * baseDelay;
        const retryDelay = Math.floor(baseDelay + jitter);
        return { shouldRetry, retryDelay };
    }
    async getFallbackData(context, strategy) {
        switch (strategy) {
            case 'cache':
                return this.getCachedFallbackData(context);
            case 'default':
                return this.getDefaultFallbackData(context);
            case 'skip':
                return undefined;
            default:
                return undefined;
        }
    }
    getCachedFallbackData(context) {
        switch (context.operation) {
            case 'listSongs':
                return {
                    Items: [],
                    Count: 0,
                    LastEvaluatedKey: undefined
                };
            case 'searchSongs':
                return {
                    Items: [],
                    Count: 0,
                    LastEvaluatedKey: undefined
                };
            case 'getCategoryStats':
                return {
                    Items: [
                        { category: 'Bhava Geete', songCount: 0 },
                        { category: 'Janapada Geete', songCount: 0 },
                        { category: 'Devara Naama', songCount: 0 },
                        { category: 'Tatva Geete', songCount: 0 },
                        { category: 'Desha Bhakti Geete', songCount: 0 },
                        { category: 'Others', songCount: 0 }
                    ]
                };
            default:
                return undefined;
        }
    }
    getDefaultFallbackData(context) {
        return this.getCachedFallbackData(context);
    }
    getResourceNotFoundMessage(context) {
        switch (context.operation) {
            case 'getSong':
                return 'The requested song could not be found.';
            case 'getUser':
                return 'User account not found.';
            case 'listSongs':
                return 'No songs are available at the moment.';
            default:
                return 'The requested resource could not be found.';
        }
    }
    getConditionalCheckMessage(context) {
        switch (context.operation) {
            case 'createSong':
                return 'A song with this information already exists.';
            case 'updateSong':
                return 'The song has been modified by another user. Please refresh and try again.';
            case 'deleteSong':
                return 'The song has already been deleted or modified.';
            default:
                return 'The operation could not be completed due to a conflict.';
        }
    }
    getValidationMessage(_context, technicalMessage) {
        if (technicalMessage.includes('required')) {
            return 'Some required information is missing. Please check your input.';
        }
        if (technicalMessage.includes('invalid')) {
            return 'Some of the provided information is invalid. Please check your input.';
        }
        if (technicalMessage.includes('length')) {
            return 'Some text fields are too long or too short. Please adjust your input.';
        }
        return 'The provided information is not valid. Please check your input and try again.';
    }
    updateErrorMetrics(error, context) {
        this.errorMetrics.errorCount++;
        this.errorMetrics.lastError = new Date();
        const errorType = error.name || 'UnknownError';
        this.errorMetrics.errorsByType[errorType] = (this.errorMetrics.errorsByType[errorType] || 0) + 1;
        this.errorMetrics.errorsByOperation[context.operation] = (this.errorMetrics.errorsByOperation[context.operation] || 0) + 1;
    }
    logError(error, context, userFriendlyError, startTime) {
        const logEntry = {
            error,
            context,
            userFriendlyError,
            timestamp: startTime,
            resolved: false
        };
        this.errorLog.push(logEntry);
        if (this.errorLog.length > 1000) {
            this.errorLog.splice(0, this.errorLog.length - 1000);
        }
        console.error('DynamoDB Error:', {
            operation: context.operation,
            errorType: error.name,
            message: userFriendlyError.message,
            severity: userFriendlyError.severity,
            tableName: context.tableName,
            itemId: context.itemId,
            timestamp: new Date(startTime).toISOString()
        });
    }
    logSuccessfulRecovery(context, attempts) {
        this.errorMetrics.successfulRecoveries++;
        console.info('DynamoDB Operation Recovered:', {
            operation: context.operation,
            attempts,
            tableName: context.tableName,
            itemId: context.itemId
        });
    }
    getAttemptCount(context) {
        const recentErrors = this.errorLog.filter(entry => entry.context.operation === context.operation &&
            Date.now() - entry.timestamp < 60000);
        return recentErrors.length + 1;
    }
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    getErrorAnalytics() {
        const recentErrors = this.errorLog
            .slice(-50)
            .map(entry => ({
            operation: entry.context.operation,
            errorType: entry.error.name || 'UnknownError',
            message: entry.userFriendlyError.message,
            severity: entry.userFriendlyError.severity,
            timestamp: new Date(entry.timestamp).toISOString(),
            resolved: entry.resolved
        }));
        const recommendations = [];
        const throttlingErrors = this.errorMetrics.errorsByType['ThrottlingException'] || 0;
        const timeoutErrors = (this.errorMetrics.errorsByType['TimeoutError'] || 0) +
            (this.errorMetrics.errorsByType['NetworkingError'] || 0);
        const validationErrors = this.errorMetrics.errorsByType['ValidationException'] || 0;
        if (throttlingErrors > 10) {
            recommendations.push('High number of throttling errors detected. Consider implementing more aggressive caching or reducing request frequency.');
        }
        if (timeoutErrors > 5) {
            recommendations.push('Network timeout errors detected. Consider implementing connection pooling or increasing timeout values.');
        }
        if (validationErrors > 5) {
            recommendations.push('Multiple validation errors detected. Consider improving input validation on the client side.');
        }
        if (this.errorMetrics.successfulRecoveries / Math.max(this.errorMetrics.errorCount, 1) < 0.5) {
            recommendations.push('Low recovery rate detected. Consider reviewing retry strategies and fallback mechanisms.');
        }
        return {
            metrics: { ...this.errorMetrics },
            recentErrors,
            recommendations
        };
    }
    clearErrorLogs() {
        this.errorLog = [];
        this.errorMetrics = {
            errorCount: 0,
            errorsByType: {},
            errorsByOperation: {},
            lastError: new Date(),
            averageRecoveryTime: 0,
            successfulRecoveries: 0
        };
    }
}
exports.DynamoDBErrorHandler = DynamoDBErrorHandler;
class DynamoDBUserError extends Error {
    constructor(message, code, severity, originalError, userAction, technicalDetails, recoverable = true) {
        super(message);
        this.name = 'DynamoDBUserError';
        this.code = code;
        this.severity = severity;
        this.originalError = originalError;
        this.userAction = userAction;
        this.technicalDetails = technicalDetails;
        this.recoverable = recoverable;
    }
}
exports.DynamoDBUserError = DynamoDBUserError;
exports.dynamoDBErrorHandler = new DynamoDBErrorHandler();
exports.default = exports.dynamoDBErrorHandler;
//# sourceMappingURL=DynamoDBErrorHandler.js.map