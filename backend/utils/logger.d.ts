export declare enum LogLevel {
    ERROR = "ERROR",
    WARN = "WARN",
    INFO = "INFO",
    DEBUG = "DEBUG"
}
interface CloudWatchConfig {
    logGroupName: string;
    logStreamName: string;
    region: string;
    retentionDays: number;
    enabled: boolean;
}
declare class Logger {
    private static instance;
    private cloudWatchClient;
    private config;
    private logBuffer;
    private sequenceToken;
    private isInitialized;
    private constructor();
    static getInstance(): Logger;
    private initializeCloudWatch;
    private createLogEntry;
    error(message: string, error?: Error, metadata?: Record<string, any>): void;
    warn(message: string, metadata?: Record<string, any>): void;
    info(message: string, metadata?: Record<string, any>): void;
    debug(message: string, metadata?: Record<string, any>): void;
    logRequest(method: string, endpoint: string, statusCode: number, duration: number, requestId?: string, userId?: string, metadata?: Record<string, any>): void;
    logDatabaseOperation(operation: string, collection: string, duration: number, success: boolean, metadata?: Record<string, any>): void;
    logColdStart(initDuration: number, metadata?: Record<string, any>): void;
    logSecurityEvent(event: string, severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL', metadata?: Record<string, any>): void;
    private writeLog;
    private flushLogs;
    flush(): Promise<void>;
    getConfig(): CloudWatchConfig;
    setLogLevel(level: LogLevel): void;
}
export declare const logger: Logger;
export declare const logError: (message: string, error?: Error, metadata?: Record<string, any>) => void;
export declare const logWarn: (message: string, metadata?: Record<string, any>) => void;
export declare const logInfo: (message: string, metadata?: Record<string, any>) => void;
export declare const logDebug: (message: string, metadata?: Record<string, any>) => void;
export declare const logRequest: (method: string, endpoint: string, statusCode: number, duration: number, requestId?: string, userId?: string, metadata?: Record<string, any>) => void;
export declare const logDatabaseOperation: (operation: string, collection: string, duration: number, success: boolean, metadata?: Record<string, any>) => void;
export declare const logColdStart: (initDuration: number, metadata?: Record<string, any>) => void;
export declare const logSecurityEvent: (event: string, severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL", metadata?: Record<string, any>) => void;
export default logger;
