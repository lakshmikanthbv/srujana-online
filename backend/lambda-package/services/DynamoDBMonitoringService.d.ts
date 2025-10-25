export interface OperationMetrics {
    operation: string;
    tableName: string;
    indexName?: string;
    executionTime: number;
    itemCount: number;
    consumedCapacity?: number;
    success: boolean;
    errorType?: string;
    timestamp: number;
}
export interface UserActivityMetrics {
    userId?: string;
    operation: string;
    endpoint: string;
    userAgent?: string;
    ipAddress?: string;
    timestamp: number;
    success: boolean;
    responseTime: number;
}
export interface SystemHealthMetrics {
    cpuUsage?: number;
    memoryUsage?: number;
    activeConnections: number;
    errorRate: number;
    averageResponseTime: number;
    timestamp: number;
}
export interface AlertThresholds {
    errorRateThreshold: number;
    responseTimeThreshold: number;
    capacityUtilizationThreshold: number;
    freeTierUsageThreshold: number;
}
export declare class DynamoDBMonitoringService {
    private cloudWatchClient;
    private metricsBuffer;
    private operationMetrics;
    private userActivityMetrics;
    private systemHealthMetrics;
    private readonly METRICS_NAMESPACE;
    private readonly BUFFER_SIZE;
    private readonly FLUSH_INTERVAL;
    private readonly METRICS_RETENTION;
    private alertThresholds;
    private freeTierUsage;
    constructor();
    trackOperation(metrics: OperationMetrics): void;
    trackUserActivity(metrics: UserActivityMetrics): void;
    trackSystemHealth(metrics: SystemHealthMetrics): void;
    trackFreeTierUsage(readCapacity?: number, writeCapacity?: number, storageBytes?: number): void;
    getAnalytics(timeRange?: number): {
        operations: any;
        userActivity: any;
        systemHealth: any;
        freeTier: any;
        alerts: any;
    };
    private addMetric;
    private flushMetrics;
    private startMetricsFlushTimer;
    private startCleanupTimer;
    private updateFreeTierUsage;
    private checkOperationAlerts;
    private checkSystemHealthAlerts;
    private checkFreeTierAlerts;
    private triggerAlert;
    private getAlertSeverity;
    private calculateOperationAnalytics;
    private calculateUserActivityAnalytics;
    private calculateSystemHealthAnalytics;
    private getFreeTierAnalytics;
    private getRecentAlerts;
    updateAlertThresholds(thresholds: Partial<AlertThresholds>): void;
    getAlertThresholds(): AlertThresholds;
}
export declare const dynamoDBMonitoringService: DynamoDBMonitoringService;
export default dynamoDBMonitoringService;
