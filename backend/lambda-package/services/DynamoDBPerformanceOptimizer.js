"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBPerformanceOptimizer = exports.DynamoDBPerformanceOptimizer = void 0;
const DynamoDBService_1 = require("./DynamoDBService");
class DynamoDBPerformanceOptimizer {
    constructor() {
        this.queryCache = new Map();
        this.performanceMetrics = new Map();
        this.cacheConfig = {
            ttl: 5 * 60 * 1000,
            maxSize: 200,
            enabled: true
        };
        this.freeTierUsage = {
            readCapacityUnits: 0,
            writeCapacityUnits: 0,
            lastReset: Date.now(),
            monthlyLimit: 25 * 60 * 60 * 24 * 30
        };
    }
    optimizeQuery(operation, params, context) {
        const recommendations = [];
        let optimizedQuery = { ...params };
        let estimatedRCU = 1;
        let useGSI = false;
        let gsiName;
        if (operation === 'scan') {
            const scanOptimization = this.optimizeScanOperation(params, context);
            optimizedQuery = scanOptimization.optimizedQuery;
            recommendations.push(...scanOptimization.recommendations);
            estimatedRCU = scanOptimization.estimatedRCU;
            if (context?.category) {
                const queryConversion = this.convertScanToQuery(params, context);
                if (queryConversion.canConvert && queryConversion.queryParams) {
                    operation = 'query';
                    optimizedQuery = queryConversion.queryParams;
                    useGSI = true;
                    gsiName = 'GSI1-CategoryIndex';
                    recommendations.push('Converted scan to GSI query for better performance');
                    estimatedRCU = Math.max(1, Math.ceil(estimatedRCU / 3));
                }
            }
        }
        else {
            const queryOptimization = this.optimizeQueryOperation(params, context);
            optimizedQuery = queryOptimization.optimizedQuery;
            recommendations.push(...queryOptimization.recommendations);
            estimatedRCU = queryOptimization.estimatedRCU;
            useGSI = queryOptimization.useGSI;
            gsiName = queryOptimization.gsiName;
        }
        if (!optimizedQuery.Limit || optimizedQuery.Limit > 50) {
            optimizedQuery.Limit = Math.min(optimizedQuery.Limit || 100, 50);
            recommendations.push('Limited result set to 50 items for better performance');
        }
        if (optimizedQuery.ConsistentRead !== false) {
            optimizedQuery.ConsistentRead = false;
            recommendations.push('Using eventually consistent reads for better performance');
        }
        if (!optimizedQuery.ProjectionExpression && context && typeof context.expectedResultSize === 'string' && context.expectedResultSize === 'small') {
            optimizedQuery.ProjectionExpression = 'PK, SK, title, category, #status, isActive, createdAt';
            optimizedQuery.ExpressionAttributeNames = {
                ...optimizedQuery.ExpressionAttributeNames,
                '#status': 'status'
            };
            recommendations.push('Added projection expression to reduce data transfer');
        }
        return {
            optimizedQuery,
            estimatedRCU,
            recommendations,
            queryType: operation,
            useGSI,
            gsiName
        };
    }
    async executeOptimizedQuery(operation, params, cacheKey, context) {
        const startTime = Date.now();
        if (cacheKey && this.cacheConfig.enabled) {
            const cachedResult = this.getCachedResult(cacheKey);
            if (cachedResult) {
                return {
                    result: cachedResult,
                    metrics: {
                        queryExecutionTime: Date.now() - startTime,
                        itemsReturned: cachedResult.Items?.length || 0,
                        itemsScanned: cachedResult.Items?.length || 0,
                        efficiency: 1.0
                    },
                    fromCache: true
                };
            }
        }
        const optimization = this.optimizeQuery(operation, params, context);
        let result;
        try {
            if (optimization.queryType === 'query') {
                result = await DynamoDBService_1.dynamoDBConnection.query(optimization.optimizedQuery);
            }
            else {
                result = await DynamoDBService_1.dynamoDBConnection.scan(optimization.optimizedQuery);
            }
        }
        catch (error) {
            throw new Error(`Optimized ${optimization.queryType} failed: ${error.message}`);
        }
        const executionTime = Date.now() - startTime;
        const metrics = {
            queryExecutionTime: executionTime,
            itemsReturned: result.Items?.length || 0,
            itemsScanned: result.ScannedCount || result.Items?.length || 0,
            consumedCapacity: result.ConsumedCapacity?.CapacityUnits,
            lastEvaluatedKey: result.LastEvaluatedKey,
            efficiency: result.ScannedCount ? (result.Items?.length || 0) / result.ScannedCount : 1.0
        };
        this.trackPerformanceMetrics(cacheKey || 'unknown', metrics);
        this.updateFreeTierUsage(metrics.consumedCapacity || optimization.estimatedRCU);
        if (cacheKey && this.cacheConfig.enabled && metrics.itemsReturned > 0) {
            this.setCachedResult(cacheKey, result);
        }
        return {
            result,
            metrics,
            fromCache: false
        };
    }
    optimizeScanOperation(params, context) {
        const recommendations = [];
        const optimizedQuery = { ...params };
        let estimatedRCU = 5;
        if (!params.Segment && context?.expectedResultSize === 'large') {
            optimizedQuery.TotalSegments = 4;
            optimizedQuery.Segment = 0;
            recommendations.push('Consider using parallel scanning for large datasets');
            estimatedRCU *= 0.7;
        }
        if (params.FilterExpression) {
            const filterOptimization = this.optimizeFilterExpression(params.FilterExpression);
            if (filterOptimization.optimized !== params.FilterExpression) {
                optimizedQuery.FilterExpression = filterOptimization.optimized;
                recommendations.push('Optimized filter expression for better performance');
            }
        }
        if (context?.expectedResultSize === 'small') {
            estimatedRCU = 2;
        }
        else if (context?.expectedResultSize === 'large') {
            estimatedRCU = 10;
        }
        return {
            optimizedQuery,
            recommendations,
            estimatedRCU
        };
    }
    optimizeQueryOperation(params, context) {
        const recommendations = [];
        const optimizedQuery = { ...params };
        let estimatedRCU = 2;
        let useGSI = !!params.IndexName;
        let gsiName = params.IndexName;
        if (params.KeyConditionExpression && !params.KeyConditionExpression.includes('AND')) {
            recommendations.push('Consider adding sort key condition for more efficient queries');
        }
        if (context?.category && !params.IndexName) {
            optimizedQuery.IndexName = 'GSI1-CategoryIndex';
            useGSI = true;
            gsiName = 'GSI1-CategoryIndex';
            recommendations.push('Using category GSI for efficient category-based queries');
            estimatedRCU = 1;
        }
        if (context?.userId && !params.IndexName) {
            optimizedQuery.IndexName = 'GSI2-UserIndex';
            useGSI = true;
            gsiName = 'GSI2-UserIndex';
            recommendations.push('Using user GSI for efficient user-based queries');
            estimatedRCU = 1;
        }
        return {
            optimizedQuery,
            recommendations,
            estimatedRCU,
            useGSI,
            gsiName
        };
    }
    convertScanToQuery(scanParams, context) {
        if (context.category && context.category !== 'All Categories') {
            const queryParams = {
                TableName: scanParams.TableName,
                IndexName: 'GSI1-CategoryIndex',
                KeyConditionExpression: 'GSI1PK = :categoryPK',
                ExpressionAttributeValues: {
                    ':categoryPK': `CATEGORY#${context.category}`,
                    ...scanParams.ExpressionAttributeValues
                },
                FilterExpression: scanParams.FilterExpression,
                ExpressionAttributeNames: scanParams.ExpressionAttributeNames,
                Limit: scanParams.Limit,
                ExclusiveStartKey: scanParams.ExclusiveStartKey,
                ProjectionExpression: scanParams.ProjectionExpression,
                ScanIndexForward: false
            };
            return {
                canConvert: true,
                queryParams
            };
        }
        if (context.userId) {
            const queryParams = {
                TableName: scanParams.TableName,
                IndexName: 'GSI2-UserIndex',
                KeyConditionExpression: 'GSI2PK = :userPK',
                ExpressionAttributeValues: {
                    ':userPK': `USER#${context.userId}`,
                    ...scanParams.ExpressionAttributeValues
                },
                FilterExpression: scanParams.FilterExpression,
                ExpressionAttributeNames: scanParams.ExpressionAttributeNames,
                Limit: scanParams.Limit,
                ExclusiveStartKey: scanParams.ExclusiveStartKey,
                ProjectionExpression: scanParams.ProjectionExpression,
                ScanIndexForward: false
            };
            return {
                canConvert: true,
                queryParams
            };
        }
        return { canConvert: false };
    }
    optimizeFilterExpression(filterExpression) {
        const improvements = [];
        let optimized = filterExpression;
        if (optimized.includes('isActive') && !optimized.startsWith('#isActive')) {
            const parts = optimized.split(' AND ');
            const isActivePart = parts.find(part => part.includes('isActive'));
            if (isActivePart) {
                const otherParts = parts.filter(part => !part.includes('isActive'));
                optimized = [isActivePart, ...otherParts].join(' AND ');
                improvements.push('Moved highly selective isActive condition first');
            }
        }
        return { optimized, improvements };
    }
    getCachedResult(cacheKey) {
        const cached = this.queryCache.get(cacheKey);
        if (!cached) {
            return null;
        }
        if (Date.now() - cached.timestamp > cached.ttl) {
            this.queryCache.delete(cacheKey);
            return null;
        }
        cached.hitCount++;
        return cached.result;
    }
    setCachedResult(cacheKey, result) {
        if (this.queryCache.size >= this.cacheConfig.maxSize) {
            let oldestKey = '';
            let oldestTime = Date.now();
            for (const [key, cache] of this.queryCache.entries()) {
                if (cache.timestamp < oldestTime) {
                    oldestTime = cache.timestamp;
                    oldestKey = key;
                }
            }
            if (oldestKey) {
                this.queryCache.delete(oldestKey);
            }
        }
        this.queryCache.set(cacheKey, {
            key: cacheKey,
            result: { ...result },
            timestamp: Date.now(),
            ttl: this.cacheConfig.ttl,
            hitCount: 0
        });
    }
    trackPerformanceMetrics(queryKey, metrics) {
        if (!this.performanceMetrics.has(queryKey)) {
            this.performanceMetrics.set(queryKey, []);
        }
        const queryMetrics = this.performanceMetrics.get(queryKey);
        queryMetrics.push(metrics);
        if (queryMetrics.length > 100) {
            queryMetrics.splice(0, queryMetrics.length - 100);
        }
    }
    updateFreeTierUsage(consumedRCU) {
        const now = Date.now();
        const monthsSinceReset = (now - this.freeTierUsage.lastReset) / (30 * 24 * 60 * 60 * 1000);
        if (monthsSinceReset >= 1) {
            this.freeTierUsage.readCapacityUnits = 0;
            this.freeTierUsage.writeCapacityUnits = 0;
            this.freeTierUsage.lastReset = now;
        }
        this.freeTierUsage.readCapacityUnits += consumedRCU;
    }
    getPerformanceAnalytics() {
        let totalHits = 0;
        let totalQueries = 0;
        const topQueries = [];
        for (const [key, cache] of this.queryCache.entries()) {
            totalHits += cache.hitCount;
            totalQueries += cache.hitCount + 1;
            topQueries.push({ key: key.substring(0, 20) + '...', hitCount: cache.hitCount });
        }
        topQueries.sort((a, b) => b.hitCount - a.hitCount);
        let totalExecutionTime = 0;
        let totalEfficiency = 0;
        let queryCount = 0;
        const slowestQueries = [];
        for (const [key, metrics] of this.performanceMetrics.entries()) {
            const avgTime = metrics.reduce((sum, m) => sum + m.queryExecutionTime, 0) / metrics.length;
            const avgEfficiency = metrics.reduce((sum, m) => sum + m.efficiency, 0) / metrics.length;
            totalExecutionTime += avgTime;
            totalEfficiency += avgEfficiency;
            queryCount++;
            slowestQueries.push({ key: key.substring(0, 20) + '...', avgTime });
        }
        slowestQueries.sort((a, b) => b.avgTime - a.avgTime);
        const recommendations = [];
        const hitRate = totalQueries > 0 ? (totalHits / totalQueries) * 100 : 0;
        const freeTierPercent = (this.freeTierUsage.readCapacityUnits / this.freeTierUsage.monthlyLimit) * 100;
        if (hitRate < 30) {
            recommendations.push('Low cache hit rate. Consider increasing cache TTL or size.');
        }
        if (freeTierPercent > 80) {
            recommendations.push('Approaching free tier limit. Consider optimizing queries or implementing more aggressive caching.');
        }
        if (queryCount > 0 && totalExecutionTime / queryCount > 1000) {
            recommendations.push('High average query execution time. Consider using GSI queries instead of scans.');
        }
        if (queryCount > 0 && totalEfficiency / queryCount < 0.5) {
            recommendations.push('Low query efficiency. Consider adding more specific filter conditions.');
        }
        return {
            cacheStats: {
                size: this.queryCache.size,
                hitRate: Math.round(hitRate * 100) / 100,
                topQueries: topQueries.slice(0, 5)
            },
            freeTierUsage: {
                readCapacityUnits: this.freeTierUsage.readCapacityUnits,
                percentageUsed: Math.round(freeTierPercent * 100) / 100,
                daysRemaining: Math.max(0, 30 - Math.floor((Date.now() - this.freeTierUsage.lastReset) / (24 * 60 * 60 * 1000)))
            },
            queryPerformance: {
                averageExecutionTime: queryCount > 0 ? Math.round(totalExecutionTime / queryCount) : 0,
                averageEfficiency: queryCount > 0 ? Math.round((totalEfficiency / queryCount) * 100) / 100 : 0,
                slowestQueries: slowestQueries.slice(0, 5)
            },
            recommendations
        };
    }
    clearCaches() {
        this.queryCache.clear();
        this.performanceMetrics.clear();
    }
    updateCacheConfig(config) {
        this.cacheConfig = { ...this.cacheConfig, ...config };
    }
    getCacheConfig() {
        return { ...this.cacheConfig };
    }
}
exports.DynamoDBPerformanceOptimizer = DynamoDBPerformanceOptimizer;
exports.dynamoDBPerformanceOptimizer = new DynamoDBPerformanceOptimizer();
exports.default = exports.dynamoDBPerformanceOptimizer;
//# sourceMappingURL=DynamoDBPerformanceOptimizer.js.map