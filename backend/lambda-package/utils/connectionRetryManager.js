"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultRetryManager = exports.ConnectionRetryManager = exports.ConnectionRetryError = void 0;
exports.withRetry = withRetry;
exports.createRetryManager = createRetryManager;
class ConnectionRetryError extends Error {
    constructor(message, attempts, totalExecutionTime, maxRetries) {
        super(message);
        this.name = 'ConnectionRetryError';
        this.attempts = attempts;
        this.totalExecutionTime = totalExecutionTime;
        this.maxRetries = maxRetries;
    }
}
exports.ConnectionRetryError = ConnectionRetryError;
class ConnectionRetryManager {
    constructor(config = {}) {
        this.attempts = [];
        this.config = {
            maxRetries: 3,
            baseDelayMs: 100,
            maxDelayMs: 1000,
            backoffMultiplier: 2,
            jitterEnabled: true,
            retryableErrors: [
                'DynamoDBServiceException',
                'ProvisionedThroughputExceededException',
                'ThrottlingException',
                'ServiceUnavailableException',
                'ConnectionTimeoutError',
                'ECONNREFUSED',
                'ENOTFOUND',
                'ETIMEDOUT',
                'ECONNRESET',
            ],
            ...config,
        };
    }
    async executeWithRetry(operation, operationName = 'database-operation') {
        const startTime = Date.now();
        this.attempts = [];
        console.log(`🔄 Starting retry operation: ${operationName} (max ${this.config.maxRetries} attempts)`);
        for (let attemptNumber = 1; attemptNumber <= this.config.maxRetries; attemptNumber++) {
            const attemptStartTime = Date.now();
            try {
                console.log(`📡 Attempt ${attemptNumber}/${this.config.maxRetries}: ${operationName}`);
                const result = await operation();
                const executionTime = Date.now() - attemptStartTime;
                const totalTime = Date.now() - startTime;
                console.log(`✅ Operation succeeded on attempt ${attemptNumber}/${this.config.maxRetries}`, {
                    operationName,
                    attemptNumber,
                    executionTime: `${executionTime}ms`,
                    totalTime: `${totalTime}ms`,
                    previousAttempts: this.attempts.length,
                });
                return result;
            }
            catch (error) {
                const executionTime = Date.now() - attemptStartTime;
                const attempt = {
                    attemptNumber,
                    delay: 0,
                    error: error,
                    timestamp: new Date(),
                    executionTime,
                };
                this.attempts.push(attempt);
                if (process.env.NODE_ENV !== 'test') {
                    console.error(`❌ Attempt ${attemptNumber}/${this.config.maxRetries} failed: ${operationName}`, {
                        error: error.message,
                        errorType: error.constructor.name,
                        attemptNumber,
                        executionTime: `${executionTime}ms`,
                        isRetryable: this.isRetryableError(error),
                        remainingAttempts: this.config.maxRetries - attemptNumber,
                    });
                }
                if (attemptNumber === this.config.maxRetries) {
                    const totalExecutionTime = Date.now() - startTime;
                    if (process.env.NODE_ENV !== 'test') {
                        console.error(`🚨 All retry attempts exhausted for ${operationName}`, {
                            totalAttempts: this.config.maxRetries,
                            totalExecutionTime: `${totalExecutionTime}ms`,
                            finalError: error.message,
                            allAttempts: this.attempts.map(a => ({
                                attempt: a.attemptNumber,
                                error: a.error.message,
                                executionTime: `${a.executionTime}ms`,
                                delay: `${a.delay}ms`,
                            })),
                        });
                    }
                    throw new ConnectionRetryError(`Connection failed after ${this.config.maxRetries} attempts: ${error.message}`, this.attempts, totalExecutionTime, this.config.maxRetries);
                }
                if (!this.isRetryableError(error)) {
                    if (process.env.NODE_ENV !== 'test') {
                        console.error(`🚫 Non-retryable error encountered: ${operationName}`, {
                            error: error.message,
                            errorType: error.constructor.name,
                            attemptNumber,
                        });
                    }
                    throw error;
                }
                const delay = this.calculateDelay(attemptNumber);
                attempt.delay = delay;
                console.log(`⏳ Retrying ${operationName} in ${delay}ms (attempt ${attemptNumber + 1}/${this.config.maxRetries})`, {
                    baseDelay: this.config.baseDelayMs,
                    calculatedDelay: delay,
                    jitterEnabled: this.config.jitterEnabled,
                    backoffMultiplier: this.config.backoffMultiplier,
                });
                await this.sleep(delay);
            }
        }
        throw new Error('Unexpected end of retry loop');
    }
    isRetryableError(error) {
        const errorMessage = error.message.toLowerCase();
        const errorName = error.constructor.name;
        return this.config.retryableErrors.some(retryableError => errorName.includes(retryableError) ||
            errorMessage.includes(retryableError.toLowerCase()));
    }
    calculateDelay(attemptNumber) {
        const exponentialDelay = this.config.baseDelayMs *
            Math.pow(this.config.backoffMultiplier, attemptNumber - 1);
        const cappedDelay = Math.min(exponentialDelay, this.config.maxDelayMs);
        if (this.config.jitterEnabled) {
            const jitterFactor = 0.5 + Math.random() * 0.5;
            return Math.floor(cappedDelay * jitterFactor);
        }
        return cappedDelay;
    }
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    getRetryStats() {
        const totalExecutionTime = this.attempts.reduce((sum, attempt) => sum + attempt.executionTime, 0);
        const averageAttemptTime = this.attempts.length > 0 ? totalExecutionTime / this.attempts.length : 0;
        const errorTypes = {};
        this.attempts.forEach(attempt => {
            const errorType = attempt.error.constructor.name;
            errorTypes[errorType] = (errorTypes[errorType] || 0) + 1;
        });
        return {
            config: { ...this.config },
            attempts: [...this.attempts],
            totalAttempts: this.attempts.length,
            totalExecutionTime,
            averageAttemptTime: Math.round(averageAttemptTime),
            errorTypes,
        };
    }
    reset() {
        this.attempts = [];
    }
}
exports.ConnectionRetryManager = ConnectionRetryManager;
exports.defaultRetryManager = new ConnectionRetryManager({
    maxRetries: 3,
    baseDelayMs: 100,
    maxDelayMs: 1000,
    backoffMultiplier: 2,
    jitterEnabled: true,
});
async function withRetry(operation, operationName = 'operation', config) {
    const retryManager = config
        ? new ConnectionRetryManager(config)
        : exports.defaultRetryManager;
    return retryManager.executeWithRetry(operation, operationName);
}
function createRetryManager(config) {
    return new ConnectionRetryManager(config);
}
//# sourceMappingURL=connectionRetryManager.js.map