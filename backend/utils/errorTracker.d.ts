export interface ErrorMetrics {
    errorType: string;
    errorMessage: string;
    endpoint?: string;
    method?: string;
    statusCode?: number;
    userId?: string;
    requestId?: string;
    stack?: string;
    timestamp: Date;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    environment: string;
    functionName?: string;
    memoryUsed?: number;
    duration?: number;
}
export interface AlertThresholds {
    errorRate: number;
    criticalErrorCount: number;
    responseTimeThreshold: number;
    memoryThreshold: number;
    timeWindow: number;
}
declare class ErrorTracker {
    private static instance;
    private cloudWatchClient;
    private snsClient;
    private errorBuffer;
    private alertThresholds;
    private lastAlertTime;
    private alertCooldownMinutes;
    private enabled;
    private constructor();
    static getInstance(): ErrorTracker;
    trackError(error: Error, context?: {
        endpoint?: string;
        method?: string;
        statusCode?: number;
        userId?: string;
        requestId?: string;
        duration?: number;
    }): Promise<void>;
    private determineSeverity;
    private sendErrorMetrics;
    private calculateErrorRate;
    private checkAlertThresholds;
    private sendAlert;
    private formatAlertMessage;
    getErrorStatistics(timeWindowMinutes?: number): {
        totalErrors: number;
        errorsByType: Record<string, number>;
        errorsBySeverity: Record<string, number>;
        errorRate: number;
        topErrors: ErrorMetrics[];
    };
    clearErrorBuffer(): void;
    updateAlertThresholds(thresholds: Partial<AlertThresholds>): void;
    getConfiguration(): {
        enabled: boolean;
        alertThresholds: AlertThresholds;
        alertCooldownMinutes: number;
        bufferSize: number;
    };
}
export declare const errorTracker: ErrorTracker;
export declare const trackError: (error: Error, context?: {
    endpoint?: string;
    method?: string;
    statusCode?: number;
    userId?: string;
    requestId?: string;
    duration?: number;
}) => Promise<void>;
export default errorTracker;
