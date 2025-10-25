"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRetryStatistics = exports.checkDatabaseHealth = exports.getDatabaseStatus = exports.disconnectDatabase = exports.connectDatabase = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const index_1 = __importDefault(require("./index"));
const connectionTimeoutWrapper_1 = require("../utils/connectionTimeoutWrapper");
const connectionRetryManager_1 = require("../utils/connectionRetryManager");
class DatabaseConnection {
    constructor() {
        this.isConnected = false;
        this.connectionPromise = null;
        this.metrics = {
            connectionTime: 0,
            lastConnected: new Date(),
            connectionCount: 0,
            errorCount: 0,
        };
        this.retryManager = new connectionRetryManager_1.ConnectionRetryManager({
            maxRetries: 3,
            baseDelayMs: 100,
            maxDelayMs: 1000,
            backoffMultiplier: 2,
            jitterEnabled: true,
        });
    }
    static getInstance() {
        if (!DatabaseConnection.instance) {
            DatabaseConnection.instance = new DatabaseConnection();
        }
        return DatabaseConnection.instance;
    }
    async connect(options = {}) {
        const { forceReconnect = false } = options;
        if (this.connectionPromise && !forceReconnect) {
            return this.connectionPromise;
        }
        if (this.isConnected && !forceReconnect) {
            console.log('📊 Database already connected');
            return;
        }
        if (this.isConnected && this.isConnectionStale()) {
            console.log('🔄 Connection is stale, reconnecting...');
            await this.disconnect();
        }
        this.connectionPromise = this.performConnection();
        return this.connectionPromise;
    }
    async performConnection() {
        const startTime = Date.now();
        this.retryManager.reset();
        try {
            await this.retryManager.executeWithRetry(async () => {
                mongoose_1.default.set('strictQuery', false);
                mongoose_1.default.set('bufferCommands', false);
                const mongooseOptions = {
                    maxPoolSize: 3,
                    minPoolSize: 0,
                    maxIdleTimeMS: 10000,
                    maxConnecting: 1,
                    connectTimeoutMS: 3000,
                    serverSelectionTimeoutMS: 2000,
                    socketTimeoutMS: 10000,
                    bufferCommands: false,
                    retryWrites: true,
                    w: 'majority',
                    heartbeatFrequencyMS: 60000,
                    compressors: ['zlib'],
                    zlibCompressionLevel: 6,
                    readPreference: 'primaryPreferred',
                    monitorCommands: index_1.default.NODE_ENV === 'development',
                    maxStalenessSeconds: 90,
                    localThresholdMS: 15,
                };
                return await connectionTimeoutWrapper_1.connectionTimeoutWrapper.wrapConnection(async () => {
                    const timeoutManager = connectionTimeoutWrapper_1.connectionTimeoutWrapper.getTimeoutManager();
                    timeoutManager.addCleanupHandler(() => {
                        try {
                            if (mongoose_1.default.connection.readyState === 2) {
                                console.log('🔌 Aborting hanging MongoDB connection...');
                                mongoose_1.default.connection.close(false);
                            }
                        }
                        catch (error) {
                            console.error('❌ Error aborting connection:', error);
                        }
                    });
                    return await mongoose_1.default.connect(index_1.default.MONGODB_URI, mongooseOptions);
                }, 'mongodb-connection-with-retry');
            }, 'database-connection');
            this.isConnected = true;
            this.connectionPromise = null;
            const connectionTime = Date.now() - startTime;
            this.metrics.connectionTime = connectionTime;
            this.metrics.lastConnected = new Date();
            this.metrics.connectionCount++;
            console.log('✅ Database connected successfully');
            console.log(`📍 Database: ${this.getDatabaseName()}`);
            console.log(`⚡ Connection time: ${connectionTime}ms`);
            const retryStats = this.retryManager.getRetryStats();
            if (retryStats.totalAttempts > 1) {
                console.log('📊 Connection retry statistics:', {
                    totalAttempts: retryStats.totalAttempts,
                    totalExecutionTime: `${retryStats.totalExecutionTime}ms`,
                    averageAttemptTime: `${retryStats.averageAttemptTime}ms`,
                    errorTypes: retryStats.errorTypes,
                });
            }
            this.setupEventListeners();
        }
        catch (error) {
            this.metrics.errorCount++;
            this.connectionPromise = null;
            if (error instanceof connectionRetryManager_1.ConnectionRetryError) {
                console.error('🚨 Database connection failed after all retry attempts:', {
                    maxRetries: error.maxRetries,
                    totalExecutionTime: `${error.totalExecutionTime}ms`,
                    finalError: error.message,
                    allAttempts: error.attempts.map(attempt => ({
                        attempt: attempt.attemptNumber,
                        error: attempt.error.message,
                        executionTime: `${attempt.executionTime}ms`,
                        delay: `${attempt.delay}ms`,
                        timestamp: attempt.timestamp.toISOString(),
                    })),
                });
            }
            else {
                console.error('❌ Database connection failed:', error);
            }
            throw error;
        }
    }
    isConnectionStale() {
        const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
        return this.metrics.lastConnected < fiveMinutesAgo;
    }
    async disconnect() {
        if (!this.isConnected) {
            return;
        }
        try {
            await mongoose_1.default.disconnect();
            this.isConnected = false;
            console.log('✅ Database disconnected successfully');
        }
        catch (error) {
            console.error('❌ Error disconnecting from database:', error);
            throw error;
        }
    }
    getConnectionStatus() {
        return {
            isConnected: this.isConnected,
            readyState: mongoose_1.default.connection.readyState,
            host: mongoose_1.default.connection.host,
            name: mongoose_1.default.connection.name,
            metrics: { ...this.metrics },
        };
    }
    getConnectionMetrics() {
        return { ...this.metrics };
    }
    getRetryStatistics() {
        return this.retryManager.getRetryStats();
    }
    async getDetailedStatus() {
        try {
            const connection = this.getConnectionStatus();
            const performance = {
                avgConnectionTime: this.metrics.connectionTime,
                connectionCount: this.metrics.connectionCount,
                errorCount: this.metrics.errorCount,
                successRate: this.metrics.connectionCount > 0
                    ? (((this.metrics.connectionCount - this.metrics.errorCount) /
                        this.metrics.connectionCount) *
                        100).toFixed(2) + '%'
                    : '0%',
                lastConnected: this.metrics.lastConnected,
                isStale: this.isConnectionStale(),
            };
            const retry = this.getRetryStatistics();
            let atlas = {};
            if (this.isConnected) {
                try {
                    const admin = mongoose_1.default.connection.db?.admin();
                    const serverStatus = await admin?.serverStatus();
                    atlas = {
                        version: serverStatus?.version,
                        uptime: serverStatus?.uptime,
                        connections: serverStatus?.connections,
                        network: serverStatus?.network,
                    };
                }
                catch (error) {
                    atlas = { error: 'Could not fetch Atlas status' };
                }
            }
            return { connection, performance, retry, atlas };
        }
        catch (error) {
            throw new Error(`Failed to get detailed status: ${error}`);
        }
    }
    async healthCheck() {
        try {
            if (!this.isConnected) {
                return false;
            }
            await (0, connectionTimeoutWrapper_1.withConnectionTimeout)(async () => {
                await mongoose_1.default.connection.db?.admin().ping();
            }, 1000, 'database-health-check');
            return true;
        }
        catch (error) {
            if (error instanceof connectionTimeoutWrapper_1.ConnectionTimeoutError) {
                console.error('❌ Database health check timed out:', error.message);
            }
            else {
                console.error('❌ Database health check failed:', error);
            }
            return false;
        }
    }
    getDatabaseName() {
        return mongoose_1.default.connection.name || 'unknown';
    }
    setupEventListeners() {
        mongoose_1.default.connection.on('connected', () => {
            console.log('📊 Mongoose connected to MongoDB');
        });
        mongoose_1.default.connection.on('error', error => {
            console.error('❌ Mongoose connection error:', error);
            this.isConnected = false;
        });
        mongoose_1.default.connection.on('disconnected', () => {
            console.log('📊 Mongoose disconnected from MongoDB');
            this.isConnected = false;
        });
        process.on('SIGINT', async () => {
            try {
                await this.disconnect();
                console.log('📊 Database connection closed through app termination');
                process.exit(0);
            }
            catch (error) {
                console.error('❌ Error during graceful shutdown:', error);
                process.exit(1);
            }
        });
    }
}
const dbConnection = DatabaseConnection.getInstance();
const connectDatabase = (options) => {
    return dbConnection.connect(options);
};
exports.connectDatabase = connectDatabase;
const disconnectDatabase = () => {
    return dbConnection.disconnect();
};
exports.disconnectDatabase = disconnectDatabase;
const getDatabaseStatus = () => {
    return dbConnection.getConnectionStatus();
};
exports.getDatabaseStatus = getDatabaseStatus;
const checkDatabaseHealth = () => {
    return dbConnection.healthCheck();
};
exports.checkDatabaseHealth = checkDatabaseHealth;
const getRetryStatistics = () => {
    return dbConnection.getRetryStatistics();
};
exports.getRetryStatistics = getRetryStatistics;
exports.default = dbConnection;
//# sourceMappingURL=database.js.map