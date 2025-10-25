interface CostThresholds {
    dailyBudget: number;
    monthlyBudget: number;
    lambdaInvocationLimit: number;
    apiRequestLimit: number;
    s3OperationLimit: number;
}
declare class CostMonitor {
    private static instance;
    private cloudWatchClient;
    private costMetrics;
    private thresholds;
    private enabled;
    private constructor();
    static getInstance(): CostMonitor;
    trackLambdaInvocation(duration: number, memoryUsed: number): Promise<void>;
    trackApiRequest(): Promise<void>;
    trackS3Operation(operation: 'GET' | 'PUT' | 'DELETE', sizeBytes?: number): Promise<void>;
    trackCloudWatchLogs(logSizeBytes: number): Promise<void>;
    private sendCostMetrics;
    private updateLocalMetrics;
    private checkCostThresholds;
    private getMonthlySpend;
    getCostStatistics(days?: number): {
        totalCost: number;
        dailyAverage: number;
        breakdown: {
            lambda: number;
            apiGateway: number;
            s3: number;
            cloudWatchLogs: number;
        };
        usage: {
            lambdaInvocations: number;
            apiRequests: number;
            s3Operations: number;
        };
        projectedMonthlyCost: number;
    };
    getCostOptimizationRecommendations(): string[];
    updateThresholds(newThresholds: Partial<CostThresholds>): void;
    getConfiguration(): {
        enabled: boolean;
        thresholds: CostThresholds;
        metricsCount: number;
    };
}
export declare const costMonitor: CostMonitor;
export default costMonitor;
