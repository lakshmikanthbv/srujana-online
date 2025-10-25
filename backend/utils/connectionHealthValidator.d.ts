export interface ConnectionHealthStatus {
    isHealthy: boolean;
    isStale: boolean;
    readyState: number;
    readyStateDescription: string;
    lastUsed: Date;
    connectionAge: number;
    pingTime?: number;
    error?: string;
}
export interface ConnectionValidationResult {
    canReuse: boolean;
    shouldReconnect: boolean;
    healthStatus: ConnectionHealthStatus;
    validationTime: number;
}
export declare class ConnectionHealthValidator {
    private static readonly STALE_CONNECTION_THRESHOLD;
    private static readonly HEALTH_CHECK_TIMEOUT;
    private static readonly READY_STATES;
    private lastHealthCheck;
    private consecutiveFailures;
    private connectionCache;
    validateConnection(): Promise<ConnectionValidationResult>;
    private getConnectionHealthStatus;
    private canReuseConnection;
    private shouldForceReconnection;
    private updateConnectionCache;
    clearConnectionCache(): void;
    private getReadyStateDescription;
    isConnectionStale(lastUsed?: Date): boolean;
    getConnectionCacheStats(): {
        lastUsed: Date;
        isValidated: boolean;
        lastValidation: Date;
        consecutiveFailures: number;
        lastHealthCheck: Date;
        cacheAge: number;
        validationAge: number;
    };
    reset(): void;
    quickValidationCheck(): {
        canReuse: boolean;
        reason: string;
    };
}
export declare const connectionHealthValidator: ConnectionHealthValidator;
