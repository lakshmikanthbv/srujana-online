export interface RetryConfig {
    maxRetries: number;
    baseDelayMs: number;
    maxDelayMs: number;
    backoffMultiplier: number;
    jitterEnabled: boolean;
    retryableErrors: string[];
}
export interface RetryAttempt {
    attemptNumber: number;
    delay: number;
    error: Error;
    timestamp: Date;
    executionTime: number;
}
export interface RetryResult<T> {
    success: boolean;
    result?: T;
    error?: Error;
    attempts: RetryAttempt[];
    totalExecutionTime: number;
    finalAttemptNumber: number;
}
export declare class ConnectionRetryError extends Error {
    readonly attempts: RetryAttempt[];
    readonly totalExecutionTime: number;
    readonly maxRetries: number;
    constructor(message: string, attempts: RetryAttempt[], totalExecutionTime: number, maxRetries: number);
}
export declare class ConnectionRetryManager {
    private readonly config;
    private attempts;
    constructor(config?: Partial<RetryConfig>);
    executeWithRetry<T>(operation: () => Promise<T>, operationName?: string): Promise<T>;
    private isRetryableError;
    private calculateDelay;
    private sleep;
    getRetryStats(): {
        config: RetryConfig;
        attempts: RetryAttempt[];
        totalAttempts: number;
        totalExecutionTime: number;
        averageAttemptTime: number;
        errorTypes: Record<string, number>;
    };
    reset(): void;
}
export declare const defaultRetryManager: ConnectionRetryManager;
export declare function withRetry<T>(operation: () => Promise<T>, operationName?: string, config?: Partial<RetryConfig>): Promise<T>;
export declare function createRetryManager(config: Partial<RetryConfig>): ConnectionRetryManager;
