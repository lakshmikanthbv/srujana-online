import { QueryCommandInput, ScanCommandInput } from '@aws-sdk/lib-dynamodb';
export interface QueryOptimizationResult {
    optimizedQuery: QueryCommandInput | ScanCommandInput;
    estimatedRCU: number;
    recommendations: string[];
    queryType: 'query' | 'scan';
    useGSI: boolean;
    gsiName?: string;
}
export interface PerformanceMetrics {
    queryExecutionTime: number;
    itemsReturned: number;
    itemsScanned: number;
    consumedCapacity?: number;
    lastEvaluatedKey?: any;
    efficiency: number;
}
export interface CacheConfig {
    ttl: number;
    maxSize: number;
    enabled: boolean;
}
export interface QueryCache {
    key: string;
    result: any;
    timestamp: number;
    ttl: number;
    hitCount: number;
}
export declare class DynamoDBPerformanceOptimizer {
    private queryCache;
    private performanceMetrics;
    private cacheConfig;
    private freeTierUsage;
    optimizeQuery(operation: 'query' | 'scan', params: QueryCommandInput | ScanCommandInput, context?: {
        expectedResultSize?: number;
        frequentlyAccessed?: boolean;
        category?: string;
        userId?: string;
    }): QueryOptimizationResult;
    executeOptimizedQuery(operation: 'query' | 'scan', params: QueryCommandInput | ScanCommandInput, cacheKey?: string, context?: any): Promise<{
        result: any;
        metrics: PerformanceMetrics;
        fromCache: boolean;
    }>;
    private optimizeScanOperation;
    private optimizeQueryOperation;
    private convertScanToQuery;
    private optimizeFilterExpression;
    private getCachedResult;
    private setCachedResult;
    private trackPerformanceMetrics;
    private updateFreeTierUsage;
    getPerformanceAnalytics(): {
        cacheStats: {
            size: number;
            hitRate: number;
            topQueries: Array<{
                key: string;
                hitCount: number;
            }>;
        };
        freeTierUsage: {
            readCapacityUnits: number;
            percentageUsed: number;
            daysRemaining: number;
        };
        queryPerformance: {
            averageExecutionTime: number;
            averageEfficiency: number;
            slowestQueries: Array<{
                key: string;
                avgTime: number;
            }>;
        };
        recommendations: string[];
    };
    clearCaches(): void;
    updateCacheConfig(config: Partial<CacheConfig>): void;
    getCacheConfig(): CacheConfig;
}
export declare const dynamoDBPerformanceOptimizer: DynamoDBPerformanceOptimizer;
export default dynamoDBPerformanceOptimizer;
