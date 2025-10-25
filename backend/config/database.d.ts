interface ConnectionOptions {
    maxRetries?: number;
    retryDelay?: number;
    forceReconnect?: boolean;
}
export interface ConnectionMetrics {
    connectionTime: number;
    lastConnected: Date;
    connectionCount: number;
    errorCount: number;
}
declare class DatabaseConnection {
    private static instance;
    private isConnected;
    private connectionPromise;
    private retryManager;
    private metrics;
    private constructor();
    static getInstance(): DatabaseConnection;
    connect(options?: ConnectionOptions): Promise<void>;
    private performConnection;
    private isConnectionStale;
    disconnect(): Promise<void>;
    getConnectionStatus(): {
        isConnected: boolean;
        readyState: number;
        host?: string;
        name?: string;
        metrics: ConnectionMetrics;
    };
    getConnectionMetrics(): ConnectionMetrics;
    getRetryStatistics(): {
        config: import("../utils/connectionRetryManager").RetryConfig;
        attempts: import("../utils/connectionRetryManager").RetryAttempt[];
        totalAttempts: number;
        totalExecutionTime: number;
        averageAttemptTime: number;
        errorTypes: Record<string, number>;
    };
    getDetailedStatus(): Promise<{
        connection: any;
        performance: any;
        retry: any;
        atlas: any;
    }>;
    healthCheck(): Promise<boolean>;
    private getDatabaseName;
    private setupEventListeners;
}
declare const dbConnection: DatabaseConnection;
export declare const connectDatabase: (options?: ConnectionOptions) => Promise<void>;
export declare const disconnectDatabase: () => Promise<void>;
export declare const getDatabaseStatus: () => {
    isConnected: boolean;
    readyState: number;
    host?: string;
    name?: string;
    metrics: ConnectionMetrics;
};
export declare const checkDatabaseHealth: () => Promise<boolean>;
export declare const getRetryStatistics: () => {
    config: import("../utils/connectionRetryManager").RetryConfig;
    attempts: import("../utils/connectionRetryManager").RetryAttempt[];
    totalAttempts: number;
    totalExecutionTime: number;
    averageAttemptTime: number;
    errorTypes: Record<string, number>;
};
export default dbConnection;
