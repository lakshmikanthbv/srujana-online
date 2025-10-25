import { APIGatewayProxyResult, Context } from 'aws-lambda';
export declare const markAsWarm: () => void;
export declare const isLambdaWarm: () => boolean;
export declare const cacheConnection: (key: string, connection: any) => void;
export declare const getCachedConnection: (key: string) => any;
export declare const clearConnectionCache: () => void;
export declare const handleWarmup: (event: any, context: Context) => Promise<APIGatewayProxyResult>;
export interface ColdStartMetrics {
    isColdStart: boolean;
    initDuration: number;
    handlerDuration: number;
    totalDuration: number;
    memoryUsed: number;
    memoryLimit: number;
}
export declare const measureColdStart: (context: Context, startTime: number) => ColdStartMetrics;
export declare const createOptimizedErrorResponse: (statusCode: number, message: string, details?: any) => APIGatewayProxyResult;
export declare const createOptimizedSuccessResponse: (data: any, statusCode?: number) => APIGatewayProxyResult;
export declare const preInitialize: () => Promise<void>;
export declare const optimizeMemoryUsage: () => void;
export declare const optimizeLambdaContext: (context: Context) => void;
export declare const analyzeBundleSize: () => void;
