"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectionTimeoutWrapper = exports.DatabaseConnectionTimeoutWrapper = exports.ConnectionTimeoutManager = exports.ConnectionTimeoutError = void 0;
exports.createTimeoutPromise = createTimeoutPromise;
exports.withConnectionTimeout = withConnectionTimeout;
class ConnectionTimeoutError extends Error {
    constructor(operationName, timeoutMs, executionTime) {
        super(`Connection operation '${operationName}' timed out after ${timeoutMs}ms (executed for ${executionTime}ms)`);
        this.name = 'ConnectionTimeoutError';
        this.operationName = operationName;
        this.timeoutMs = timeoutMs;
        this.executionTime = executionTime;
    }
}
exports.ConnectionTimeoutError = ConnectionTimeoutError;
class ConnectionTimeoutManager {
    constructor() {
        this.timeoutId = null;
        this.isAborted = false;
        this.startTime = 0;
        this.cleanupHandlers = [];
    }
    async withTimeout(operation, config) {
        this.reset();
        this.startTime = Date.now();
        return new Promise((resolve, reject) => {
            this.timeoutId = setTimeout(() => {
                const executionTime = Date.now() - this.startTime;
                this.isAborted = true;
                console.error(`⏰ Connection timeout: ${config.operationName} exceeded ${config.totalTimeoutMs}ms limit`, {
                    operationName: config.operationName,
                    timeoutMs: config.totalTimeoutMs,
                    executionTime,
                    timestamp: new Date().toISOString(),
                });
                this.executeCleanup();
                reject(new ConnectionTimeoutError(config.operationName, config.totalTimeoutMs, executionTime));
            }, config.totalTimeoutMs);
            operation()
                .then(result => {
                if (!this.isAborted) {
                    const executionTime = Date.now() - this.startTime;
                    this.clearTimeout();
                    console.log(`✅ Connection operation completed: ${config.operationName} in ${executionTime}ms`);
                    resolve(result);
                }
            })
                .catch(error => {
                if (!this.isAborted) {
                    const executionTime = Date.now() - this.startTime;
                    this.clearTimeout();
                    console.error(`❌ Connection operation failed: ${config.operationName} after ${executionTime}ms`, {
                        error: error.message,
                        operationName: config.operationName,
                        executionTime,
                    });
                    reject(error);
                }
            });
        });
    }
    addCleanupHandler(handler) {
        this.cleanupHandlers.push(handler);
    }
    isOperationAborted() {
        return this.isAborted;
    }
    getExecutionTime() {
        return this.startTime > 0 ? Date.now() - this.startTime : 0;
    }
    clearTimeout() {
        if (this.timeoutId) {
            clearTimeout(this.timeoutId);
            this.timeoutId = null;
        }
    }
    executeCleanup() {
        this.cleanupHandlers.forEach(handler => {
            try {
                handler();
            }
            catch (error) {
                console.error('❌ Error executing cleanup handler:', error);
            }
        });
    }
    reset() {
        this.clearTimeout();
        this.isAborted = false;
        this.startTime = 0;
        this.cleanupHandlers = [];
    }
}
exports.ConnectionTimeoutManager = ConnectionTimeoutManager;
class DatabaseConnectionTimeoutWrapper {
    constructor() {
        this.timeoutManager = new ConnectionTimeoutManager();
    }
    async wrapConnection(connectionOperation, operationName = 'database-connection') {
        const config = {
            totalTimeoutMs: DatabaseConnectionTimeoutWrapper.DEFAULT_TIMEOUT_MS,
            operationName,
            enableCleanup: true,
        };
        this.addConnectionCleanupHandlers();
        try {
            return await this.timeoutManager.withTimeout(connectionOperation, config);
        }
        catch (error) {
            if (error instanceof ConnectionTimeoutError) {
                this.emitTimeoutMetrics(error);
                throw new Error(`Database connection failed: Operation timed out after ${error.timeoutMs}ms. ` +
                    'Please check your network connection and try again.');
            }
            throw error;
        }
    }
    async wrapConnectionWithTimeout(connectionOperation, timeoutMs, operationName = 'database-connection') {
        const config = {
            totalTimeoutMs: timeoutMs,
            operationName,
            enableCleanup: true,
        };
        this.addConnectionCleanupHandlers();
        return await this.timeoutManager.withTimeout(connectionOperation, config);
    }
    addConnectionCleanupHandlers() {
        this.timeoutManager.addCleanupHandler(() => {
            console.log('🧹 Executing connection timeout cleanup...');
            try {
                console.log('🔌 Attempting to abort hanging connection...');
            }
            catch (error) {
                console.error('❌ Error during connection cleanup:', error);
            }
        });
        this.timeoutManager.addCleanupHandler(() => {
            console.log('📊 Recording timeout metrics...');
        });
    }
    emitTimeoutMetrics(error) {
        const metrics = {
            operationName: error.operationName,
            timeoutMs: error.timeoutMs,
            executionTime: error.executionTime,
            timestamp: new Date().toISOString(),
            environment: process.env.NODE_ENV || 'unknown',
        };
        console.error('📊 Connection timeout metrics:', metrics);
        if (process.env.NODE_ENV === 'production') {
            console.log('📈 Would emit timeout metrics to CloudWatch:', metrics);
        }
    }
    getTimeoutManager() {
        return this.timeoutManager;
    }
}
exports.DatabaseConnectionTimeoutWrapper = DatabaseConnectionTimeoutWrapper;
DatabaseConnectionTimeoutWrapper.DEFAULT_TIMEOUT_MS = 5000;
function createTimeoutPromise(operation, timeoutMs, operationName) {
    const startTime = Date.now();
    const timeoutPromise = new Promise((_, reject) => {
        const timeoutId = setTimeout(() => {
            const executionTime = Date.now() - startTime;
            reject(new ConnectionTimeoutError(operationName, timeoutMs, executionTime));
        }, timeoutMs);
        operation.finally(() => {
            clearTimeout(timeoutId);
        });
    });
    return Promise.race([operation, timeoutPromise]);
}
async function withConnectionTimeout(operation, timeoutMs = 5000, operationName = 'connection-operation') {
    const wrapper = new DatabaseConnectionTimeoutWrapper();
    return wrapper.wrapConnectionWithTimeout(operation, timeoutMs, operationName);
}
exports.connectionTimeoutWrapper = new DatabaseConnectionTimeoutWrapper();
//# sourceMappingURL=connectionTimeoutWrapper.js.map