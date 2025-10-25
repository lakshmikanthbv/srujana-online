export interface ErrorContext {
    operation: string;
    tableName?: string;
    indexName?: string;
    itemId?: string;
    userId?: string;
    timestamp: number;
    requestId?: string;
}
export interface ErrorRecoveryOptions {
    maxRetries: number;
    retryDelay: number;
    exponentialBackoff: boolean;
    fallbackStrategy?: 'cache' | 'default' | 'skip';
}
export interface UserFriendlyError {
    message: string;
    code: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    userAction?: string;
    technicalDetails?: string;
    recoverable: boolean;
}
export interface ErrorMetrics {
    errorCount: number;
    errorsByType: Record<string, number>;
    errorsByOperation: Record<string, number>;
    lastError: Date;
    averageRecoveryTime: number;
    successfulRecoveries: number;
}
export declare class DynamoDBErrorHandler {
    private errorMetrics;
    private errorLog;
    private defaultRecoveryOptions;
    handleError(error: Error, context: ErrorContext, recoveryOptions?: Partial<ErrorRecoveryOptions>): Promise<{
        userFriendlyError: UserFriendlyError;
        shouldRetry: boolean;
        retryDelay: number;
        fallbackData?: any;
    }>;
    executeWithRetry<T>(operation: () => Promise<T>, context: ErrorContext, recoveryOptions?: Partial<ErrorRecoveryOptions>): Promise<T>;
    private convertToUserFriendlyError;
    private determineRetryStrategy;
    private getFallbackData;
    private getCachedFallbackData;
    private getDefaultFallbackData;
    private getResourceNotFoundMessage;
    private getConditionalCheckMessage;
    private getValidationMessage;
    private updateErrorMetrics;
    private logError;
    private logSuccessfulRecovery;
    private getAttemptCount;
    private sleep;
    getErrorAnalytics(): {
        metrics: ErrorMetrics;
        recentErrors: Array<{
            operation: string;
            errorType: string;
            message: string;
            severity: string;
            timestamp: string;
            resolved: boolean;
        }>;
        recommendations: string[];
    };
    clearErrorLogs(): void;
}
export declare class DynamoDBUserError extends Error {
    readonly code: string;
    readonly severity: 'low' | 'medium' | 'high' | 'critical';
    readonly originalError: Error;
    readonly userAction?: string;
    readonly technicalDetails?: string;
    readonly recoverable: boolean;
    constructor(message: string, code: string, severity: 'low' | 'medium' | 'high' | 'critical', originalError: Error, userAction?: string, technicalDetails?: string, recoverable?: boolean);
}
export declare const dynamoDBErrorHandler: DynamoDBErrorHandler;
export default dynamoDBErrorHandler;
