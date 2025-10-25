export interface TimeoutConfig {
    totalTimeoutMs: number;
    operationName: string;
    enableCleanup: boolean;
}
export interface TimeoutResult<T> {
    result: T;
    executionTime: number;
    timedOut: boolean;
}
export declare class ConnectionTimeoutError extends Error {
    readonly operationName: string;
    readonly timeoutMs: number;
    readonly executionTime: number;
    constructor(operationName: string, timeoutMs: number, executionTime: number);
}
export declare class ConnectionTimeoutManager {
    private timeoutId;
    private isAborted;
    private startTime;
    private cleanupHandlers;
    withTimeout<T>(operation: () => Promise<T>, config: TimeoutConfig): Promise<T>;
    addCleanupHandler(handler: () => void): void;
    isOperationAborted(): boolean;
    getExecutionTime(): number;
    private clearTimeout;
    private executeCleanup;
    private reset;
}
export declare class DatabaseConnectionTimeoutWrapper {
    private static readonly DEFAULT_TIMEOUT_MS;
    private timeoutManager;
    constructor();
    wrapConnection<T>(connectionOperation: () => Promise<T>, operationName?: string): Promise<T>;
    wrapConnectionWithTimeout<T>(connectionOperation: () => Promise<T>, timeoutMs: number, operationName?: string): Promise<T>;
    private addConnectionCleanupHandlers;
    private emitTimeoutMetrics;
    getTimeoutManager(): ConnectionTimeoutManager;
}
export declare function createTimeoutPromise<T>(operation: Promise<T>, timeoutMs: number, operationName: string): Promise<T>;
export declare function withConnectionTimeout<T>(operation: () => Promise<T>, timeoutMs?: number, operationName?: string): Promise<T>;
export declare const connectionTimeoutWrapper: DatabaseConnectionTimeoutWrapper;
