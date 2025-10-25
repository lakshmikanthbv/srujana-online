"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyzeBundleSize = exports.optimizeLambdaContext = exports.optimizeMemoryUsage = exports.preInitialize = exports.createOptimizedSuccessResponse = exports.createOptimizedErrorResponse = exports.measureColdStart = exports.handleWarmup = exports.clearConnectionCache = exports.getCachedConnection = exports.cacheConnection = exports.isLambdaWarm = exports.markAsWarm = void 0;
let isWarm = false;
const connectionCache = new Map();
const markAsWarm = () => {
    isWarm = true;
};
exports.markAsWarm = markAsWarm;
const isLambdaWarm = () => {
    return isWarm;
};
exports.isLambdaWarm = isLambdaWarm;
const cacheConnection = (key, connection) => {
    connectionCache.set(key, connection);
};
exports.cacheConnection = cacheConnection;
const getCachedConnection = (key) => {
    return connectionCache.get(key);
};
exports.getCachedConnection = getCachedConnection;
const clearConnectionCache = () => {
    connectionCache.clear();
};
exports.clearConnectionCache = clearConnectionCache;
const handleWarmup = async (event, context) => {
    if (event.source === 'aws.events' &&
        event['detail-type'] === 'Scheduled Event') {
        console.log('Warmup event received, keeping Lambda warm');
        (0, exports.markAsWarm)();
        return {
            statusCode: 200,
            body: JSON.stringify({
                message: 'Lambda warmed up successfully',
                timestamp: new Date().toISOString(),
                remainingTime: context.getRemainingTimeInMillis(),
            }),
        };
    }
    return {
        statusCode: 400,
        body: JSON.stringify({ message: 'Invalid warmup event' }),
    };
};
exports.handleWarmup = handleWarmup;
const measureColdStart = (context, startTime) => {
    const endTime = Date.now();
    const totalDuration = endTime - startTime;
    const isColdStart = !isWarm;
    if (!isWarm) {
        (0, exports.markAsWarm)();
    }
    return {
        isColdStart,
        initDuration: isColdStart ? totalDuration : 0,
        handlerDuration: totalDuration,
        totalDuration,
        memoryUsed: parseInt(context.memoryLimitInMB) - context.getRemainingTimeInMillis(),
        memoryLimit: parseInt(context.memoryLimitInMB),
    };
};
exports.measureColdStart = measureColdStart;
const createOptimizedErrorResponse = (statusCode, message, details) => {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({
            success: false,
            error: {
                message,
                details,
                timestamp: new Date().toISOString(),
            },
        }),
    };
};
exports.createOptimizedErrorResponse = createOptimizedErrorResponse;
const createOptimizedSuccessResponse = (data, statusCode = 200) => {
    return {
        statusCode,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        },
        body: JSON.stringify({
            success: true,
            data,
            timestamp: new Date().toISOString(),
        }),
    };
};
exports.createOptimizedSuccessResponse = createOptimizedSuccessResponse;
const preInitialize = async () => {
    try {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const phoneRegex = /^\+?[\d\s-()]+$/;
        (0, exports.cacheConnection)('emailRegex', emailRegex);
        (0, exports.cacheConnection)('phoneRegex', phoneRegex);
        const now = new Date();
        (0, exports.cacheConnection)('currentDate', now);
        console.log('Pre-initialization completed');
    }
    catch (error) {
        console.error('Pre-initialization failed:', error);
    }
};
exports.preInitialize = preInitialize;
const optimizeMemoryUsage = () => {
    if (global.gc) {
        global.gc();
    }
    if (connectionCache.size > 10) {
        const entries = Array.from(connectionCache.entries());
        connectionCache.clear();
        entries.slice(-5).forEach(([key, value]) => {
            connectionCache.set(key, value);
        });
    }
};
exports.optimizeMemoryUsage = optimizeMemoryUsage;
const optimizeLambdaContext = (context) => {
    context.callbackWaitsForEmptyEventLoop = false;
    context.done = (error, _result) => {
        (0, exports.optimizeMemoryUsage)();
        if (error) {
            console.error('Lambda execution error:', error);
        }
    };
};
exports.optimizeLambdaContext = optimizeLambdaContext;
const analyzeBundleSize = () => {
    if (process.env.NODE_ENV === 'development') {
        const used = process.memoryUsage();
        console.log('Memory usage:');
        for (const key in used) {
            console.log(`${key}: ${Math.round((used[key] / 1024 / 1024) * 100) / 100} MB`);
        }
    }
};
exports.analyzeBundleSize = analyzeBundleSize;
//# sourceMappingURL=coldStartOptimizer.js.map