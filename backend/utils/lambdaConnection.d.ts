interface LambdaContext {
    awsRequestId: string;
    functionName: string;
    functionVersion: string;
    memoryLimitInMB: string;
    getRemainingTimeInMillis: () => number;
}
interface ConnectionAttemptLog {
    requestId: string;
    startTime: Date;
    endTime?: Date;
    duration?: number;
    success: boolean;
    error?: string;
    errorType?: string;
    retryAttempts?: number;
    connectionReused: boolean;
    memoryUsage?: NodeJS.MemoryUsage;
}
export declare const withDatabaseConnection: (handler: Function) => (event: any, context: LambdaContext) => Promise<any>;
export declare const getLambdaConnectionStats: () => {
    cache: {
        containerAge: number;
        containerAgeMinutes: number;
        avgRequestsPerMinute: number;
        successRate: string;
        averageConnectionTime: number;
        isConnected: boolean;
        lastUsed: Date;
        requestCount: number;
        containerStartTime: Date;
        totalConnectionTime: number;
        successfulConnections: number;
        failedConnections: number;
    };
    health: {
        isStale: boolean;
        cacheAgeMinutes: number;
        validationAgeMinutes: number;
        lastUsed: Date;
        isValidated: boolean;
        lastValidation: Date;
        consecutiveFailures: number;
        lastHealthCheck: Date;
        cacheAge: number;
        validationAge: number;
    };
    retry: {
        config: import("./connectionRetryManager").RetryConfig;
        attempts: import("./connectionRetryManager").RetryAttempt[];
        totalAttempts: number;
        totalExecutionTime: number;
        averageAttemptTime: number;
        errorTypes: Record<string, number>;
    };
    cloudWatch: {
        totalAttempts: number;
        recentAttempts: {
            requestId: string;
            success: boolean;
            duration: number | undefined;
            connectionReused: boolean;
            retryAttempts: number | undefined;
            errorType: string | undefined;
            timestamp: string;
        }[];
        connectionSuccess: number;
        connectionFailure: number;
        connectionTimeout: number;
        connectionReuse: number;
        averageConnectionTime: number;
        retryAttempts: number;
    };
    lambda: {
        memoryLimit: string | undefined;
        functionName: string | undefined;
        functionVersion: string | undefined;
        logGroup: string | undefined;
        logStream: string | undefined;
        region: string | undefined;
        environment: string | undefined;
    };
    performance: {
        memoryUsage: NodeJS.MemoryUsage;
        uptime: number;
        containerStartTime: string;
        lastConnectionTime: string;
    };
    isConnected: boolean;
    readyState: number;
    host?: string;
    name?: string;
    metrics: import("../config/database").ConnectionMetrics;
};
export declare const cleanupConnections: () => Promise<void>;
export declare const validateConnectionReadyState: () => {
    isReady: boolean;
    reason: string;
};
export declare const monitorConnectionPerformance: () => {
    warnings: string[];
    recommendations: string[];
    healthScore: {
        score: number;
        grade: string;
        factors: Record<string, number>;
    };
    cache: {
        containerAge: number;
        containerAgeMinutes: number;
        avgRequestsPerMinute: number;
        successRate: string;
        averageConnectionTime: number;
        isConnected: boolean;
        lastUsed: Date;
        requestCount: number;
        containerStartTime: Date;
        totalConnectionTime: number;
        successfulConnections: number;
        failedConnections: number;
    };
    health: {
        isStale: boolean;
        cacheAgeMinutes: number;
        validationAgeMinutes: number;
        lastUsed: Date;
        isValidated: boolean;
        lastValidation: Date;
        consecutiveFailures: number;
        lastHealthCheck: Date;
        cacheAge: number;
        validationAge: number;
    };
    retry: {
        config: import("./connectionRetryManager").RetryConfig;
        attempts: import("./connectionRetryManager").RetryAttempt[];
        totalAttempts: number;
        totalExecutionTime: number;
        averageAttemptTime: number;
        errorTypes: Record<string, number>;
    };
    cloudWatch: {
        totalAttempts: number;
        recentAttempts: {
            requestId: string;
            success: boolean;
            duration: number | undefined;
            connectionReused: boolean;
            retryAttempts: number | undefined;
            errorType: string | undefined;
            timestamp: string;
        }[];
        connectionSuccess: number;
        connectionFailure: number;
        connectionTimeout: number;
        connectionReuse: number;
        averageConnectionTime: number;
        retryAttempts: number;
    };
    lambda: {
        memoryLimit: string | undefined;
        functionName: string | undefined;
        functionVersion: string | undefined;
        logGroup: string | undefined;
        logStream: string | undefined;
        region: string | undefined;
        environment: string | undefined;
    };
    performance: {
        memoryUsage: NodeJS.MemoryUsage;
        uptime: number;
        containerStartTime: string;
        lastConnectionTime: string;
    };
    isConnected: boolean;
    readyState: number;
    host?: string;
    name?: string;
    metrics: import("../config/database").ConnectionMetrics;
};
export declare const getConnectionAttemptHistory: (limit?: number) => ConnectionAttemptLog[];
export declare const getCloudWatchMetricsSummary: () => {
    totalAttempts: number;
    successRate: string;
    failureRate: string;
    timeoutRate: string;
    reuseRate: string;
    averageRetryAttempts: string;
    connectionSuccess: number;
    connectionFailure: number;
    connectionTimeout: number;
    connectionReuse: number;
    averageConnectionTime: number;
    retryAttempts: number;
};
export declare const resetConnectionMetrics: () => void;
export declare const testConnectionWithTimeout: (timeoutMs?: number) => Promise<{
    success: boolean;
    duration: number;
    error?: string;
    metrics: any;
}>;
export declare const handleConnectionError: (error: Error, context: LambdaContext, connectionInfo?: {
    connectionReused: boolean;
    retryAttempts: number;
    totalTime: number;
}) => never;
export {};
