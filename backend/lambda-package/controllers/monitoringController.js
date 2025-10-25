"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.healthCheck = exports.getMonitoringAnalytics = exports.getErrorAnalytics = exports.getPerformanceAnalytics = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const DynamoDBErrorHandler_1 = require("../services/DynamoDBErrorHandler");
const DynamoDBMonitoringService_1 = require("../services/DynamoDBMonitoringService");
const DynamoDBPerformanceOptimizer_1 = require("../services/DynamoDBPerformanceOptimizer");
exports.getPerformanceAnalytics = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const analytics = DynamoDBPerformanceOptimizer_1.dynamoDBPerformanceOptimizer.getPerformanceAnalytics();
    res.json({
        success: true,
        data: analytics
    });
});
exports.getErrorAnalytics = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const analytics = DynamoDBErrorHandler_1.dynamoDBErrorHandler.getErrorAnalytics();
    res.json({
        success: true,
        data: analytics
    });
});
exports.getMonitoringAnalytics = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const timeRange = parseInt(req.query.timeRange) || 3600000;
    const analytics = DynamoDBMonitoringService_1.dynamoDBMonitoringService.getAnalytics(timeRange);
    res.json({
        success: true,
        data: analytics
    });
});
exports.healthCheck = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const performanceStats = DynamoDBPerformanceOptimizer_1.dynamoDBPerformanceOptimizer.getPerformanceAnalytics();
    const errorStats = DynamoDBErrorHandler_1.dynamoDBErrorHandler.getErrorAnalytics();
    const health = {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        performance: {
            cacheHitRate: performanceStats.cacheStats.hitRate,
            freeTierUsage: performanceStats.freeTierUsage.percentageUsed,
            averageResponseTime: performanceStats.queryPerformance.averageExecutionTime
        },
        errors: {
            totalErrors: errorStats.metrics.errorCount,
            recentErrors: errorStats.recentErrors.length
        }
    };
    res.json({
        success: true,
        data: health
    });
});
//# sourceMappingURL=monitoringController.js.map