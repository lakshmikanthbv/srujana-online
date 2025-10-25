import { StandardUnit } from '@aws-sdk/client-cloudwatch';
interface PerformanceMetrics {
    coldStart: boolean;
    initTime: number;
    dbConnectionTime?: number;
    requestProcessingTime?: number;
    totalTime: number;
    memoryUsed?: number;
    errorCount?: number;
    statusCode?: number;
}
declare class PerformanceOptimizer {
    private static instance;
    private isColdStart;
    private initStartTime;
    private metrics;
    private cloudWatchClient;
    private cloudWatchConfig;
    private constructor();
    static getInstance(): PerformanceOptimizer;
    private warmUpModules;
    private preCompileRegexPatterns;
    private initializeConnectionPools;
    markColdStartEnd(): void;
    startRequest(): {
        requestId: string;
        startTime: number;
    };
    recordMetrics(requestId: string, startTime: number, dbConnectionTime?: number, statusCode?: number, errorCount?: number): PerformanceMetrics;
    private sendMetricsToCloudWatch;
    getAverageMetrics(): Partial<PerformanceMetrics>;
    optimizeMemory(): void;
    sendCustomMetric(metricName: string, value: number, unit?: StandardUnit, dimensions?: {
        [key: string]: string;
    }): Promise<void>;
    trackEndpointPerformance(endpoint: string, method: string, duration: number, statusCode: number): Promise<void>;
    trackDatabaseOperation(operation: string, duration: number, success: boolean): Promise<void>;
    getPerformanceRecommendations(): string[];
    getPerformanceStatus(): {
        status: 'healthy' | 'warning' | 'critical';
        metrics: Partial<PerformanceMetrics>;
        recommendations: string[];
    };
}
export declare const performanceOptimizer: PerformanceOptimizer;
export declare const withPerformanceTracking: (handler: Function) => (event: any, context: any, callback?: Function) => Promise<any>;
export declare const performanceMiddleware: (req: any, res: any, next: any) => void;
export default performanceOptimizer;
