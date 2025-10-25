"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectionHealthValidator = exports.ConnectionHealthValidator = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const connectionTimeoutWrapper_1 = require("./connectionTimeoutWrapper");
class ConnectionHealthValidator {
    constructor() {
        this.lastHealthCheck = new Date();
        this.consecutiveFailures = 0;
        this.connectionCache = {
            lastUsed: new Date(),
            isValidated: false,
            lastValidation: new Date(),
        };
    }
    async validateConnection() {
        const startTime = Date.now();
        try {
            const healthStatus = await this.getConnectionHealthStatus();
            const canReuse = this.canReuseConnection(healthStatus);
            const shouldReconnect = this.shouldForceReconnection(healthStatus);
            this.updateConnectionCache(canReuse);
            const validationTime = Date.now() - startTime;
            console.log('🔍 Connection validation completed:', {
                canReuse,
                shouldReconnect,
                validationTime: `${validationTime}ms`,
                readyState: healthStatus.readyStateDescription,
                isStale: healthStatus.isStale,
                connectionAge: `${Math.round(healthStatus.connectionAge / 1000)}s`,
                consecutiveFailures: this.consecutiveFailures,
            });
            return {
                canReuse,
                shouldReconnect,
                healthStatus,
                validationTime,
            };
        }
        catch (error) {
            this.consecutiveFailures++;
            this.clearConnectionCache();
            console.error('❌ Connection validation failed:', {
                error: error instanceof Error ? error.message : 'Unknown error',
                consecutiveFailures: this.consecutiveFailures,
                validationTime: `${Date.now() - startTime}ms`,
            });
            return {
                canReuse: false,
                shouldReconnect: true,
                healthStatus: {
                    isHealthy: false,
                    isStale: true,
                    readyState: mongoose_1.default.connection.readyState,
                    readyStateDescription: this.getReadyStateDescription(mongoose_1.default.connection.readyState),
                    lastUsed: this.connectionCache.lastUsed,
                    connectionAge: Date.now() - this.connectionCache.lastUsed.getTime(),
                    error: error instanceof Error ? error.message : 'Validation failed',
                },
                validationTime: Date.now() - startTime,
            };
        }
    }
    async getConnectionHealthStatus() {
        const currentTime = Date.now();
        const connectionAge = currentTime - this.connectionCache.lastUsed.getTime();
        const readyState = mongoose_1.default.connection.readyState;
        const readyStateDescription = this.getReadyStateDescription(readyState);
        const isStale = connectionAge > ConnectionHealthValidator.STALE_CONNECTION_THRESHOLD;
        const healthStatus = {
            isHealthy: false,
            isStale,
            readyState,
            readyStateDescription,
            lastUsed: this.connectionCache.lastUsed,
            connectionAge,
        };
        if (readyState !== 1) {
            healthStatus.error = `Connection not ready: ${readyStateDescription}`;
            return healthStatus;
        }
        try {
            const pingStartTime = Date.now();
            await (0, connectionTimeoutWrapper_1.withConnectionTimeout)(async () => {
                await mongoose_1.default.connection.db?.admin().ping();
            }, ConnectionHealthValidator.HEALTH_CHECK_TIMEOUT, 'connection-health-ping');
            const pingTime = Date.now() - pingStartTime;
            healthStatus.isHealthy = true;
            healthStatus.pingTime = pingTime;
            this.consecutiveFailures = 0;
            this.lastHealthCheck = new Date();
        }
        catch (error) {
            this.consecutiveFailures++;
            if (error instanceof connectionTimeoutWrapper_1.ConnectionTimeoutError) {
                healthStatus.error = `Health check timed out after ${error.timeoutMs}ms`;
            }
            else {
                healthStatus.error =
                    error instanceof Error ? error.message : 'Ping failed';
            }
            console.warn('⚠️ Connection health check failed:', {
                error: healthStatus.error,
                consecutiveFailures: this.consecutiveFailures,
                connectionAge: `${Math.round(connectionAge / 1000)}s`,
            });
        }
        return healthStatus;
    }
    canReuseConnection(healthStatus) {
        if (!healthStatus.isHealthy) {
            return false;
        }
        if (healthStatus.isStale) {
            console.log('🕐 Connection is stale (>5 minutes), cannot reuse');
            return false;
        }
        if (healthStatus.readyState !== 1) {
            console.log(`🔌 Connection ready state is ${healthStatus.readyStateDescription}, cannot reuse`);
            return false;
        }
        if (this.consecutiveFailures >= 3) {
            console.log('🚨 Too many consecutive health check failures, cannot reuse');
            return false;
        }
        return true;
    }
    shouldForceReconnection(healthStatus) {
        if (healthStatus.isStale) {
            return true;
        }
        if (!healthStatus.isHealthy) {
            return true;
        }
        if (healthStatus.readyState === 0 || healthStatus.readyState === 3) {
            return true;
        }
        if (this.consecutiveFailures >= 2) {
            return true;
        }
        return false;
    }
    updateConnectionCache(isValid) {
        this.connectionCache.lastValidation = new Date();
        this.connectionCache.isValidated = isValid;
        if (isValid) {
            this.connectionCache.lastUsed = new Date();
        }
    }
    clearConnectionCache() {
        this.connectionCache = {
            lastUsed: new Date(),
            isValidated: false,
            lastValidation: new Date(),
        };
        console.log('🧹 Connection cache cleared due to validation failure');
    }
    getReadyStateDescription(readyState) {
        return ConnectionHealthValidator.READY_STATES[readyState] || 'unknown';
    }
    isConnectionStale(lastUsed) {
        const referenceTime = lastUsed || this.connectionCache.lastUsed;
        const connectionAge = Date.now() - referenceTime.getTime();
        return connectionAge > ConnectionHealthValidator.STALE_CONNECTION_THRESHOLD;
    }
    getConnectionCacheStats() {
        return {
            lastUsed: this.connectionCache.lastUsed,
            isValidated: this.connectionCache.isValidated,
            lastValidation: this.connectionCache.lastValidation,
            consecutiveFailures: this.consecutiveFailures,
            lastHealthCheck: this.lastHealthCheck,
            cacheAge: Date.now() - this.connectionCache.lastUsed.getTime(),
            validationAge: Date.now() - this.connectionCache.lastValidation.getTime(),
        };
    }
    reset() {
        this.consecutiveFailures = 0;
        this.lastHealthCheck = new Date();
        this.clearConnectionCache();
        console.log('🔄 Connection health validator reset');
    }
    quickValidationCheck() {
        const readyState = mongoose_1.default.connection.readyState;
        if (readyState !== 1) {
            return {
                canReuse: false,
                reason: `Connection not ready: ${this.getReadyStateDescription(readyState)}`,
            };
        }
        if (this.isConnectionStale()) {
            return {
                canReuse: false,
                reason: 'Connection is stale (>5 minutes old)',
            };
        }
        if (this.consecutiveFailures >= 3) {
            return {
                canReuse: false,
                reason: `Too many consecutive failures: ${this.consecutiveFailures}`,
            };
        }
        return {
            canReuse: true,
            reason: 'Connection appears healthy',
        };
    }
}
exports.ConnectionHealthValidator = ConnectionHealthValidator;
ConnectionHealthValidator.STALE_CONNECTION_THRESHOLD = 5 * 60 * 1000;
ConnectionHealthValidator.HEALTH_CHECK_TIMEOUT = 1000;
ConnectionHealthValidator.READY_STATES = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
    99: 'uninitialized',
};
exports.connectionHealthValidator = new ConnectionHealthValidator();
//# sourceMappingURL=connectionHealthValidator.js.map