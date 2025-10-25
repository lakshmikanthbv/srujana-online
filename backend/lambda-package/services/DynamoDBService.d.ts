import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchGetCommandInput, BatchWriteCommandInput, DeleteCommandInput, DynamoDBDocumentClient, GetCommandInput, PutCommandInput, QueryCommandInput, ScanCommandInput, UpdateCommandInput } from '@aws-sdk/lib-dynamodb';
export interface DynamoDBConnectionOptions {
    region?: string;
    endpoint?: string;
    maxRetries?: number;
    timeout?: number;
}
export interface DynamoDBMetrics {
    connectionTime: number;
    lastConnected: Date;
    operationCount: number;
    errorCount: number;
    successRate: string;
}
export interface DynamoDBError extends Error {
    code?: string;
    statusCode?: number;
    retryable?: boolean;
}
declare class DynamoDBConnection {
    private static instance;
    private client;
    private docClient;
    private isConnected;
    private metrics;
    private constructor();
    static getInstance(): DynamoDBConnection;
    connect(options?: DynamoDBConnectionOptions): Promise<void>;
    disconnect(): Promise<void>;
    getClient(): DynamoDBClient;
    getDocumentClient(): DynamoDBDocumentClient;
    healthCheck(): Promise<boolean>;
    getConnectionStatus(): {
        isConnected: boolean;
        region?: string;
        metrics: DynamoDBMetrics;
    };
    updateMetrics(success: boolean): void;
    handleError(error: Error, operation: string): DynamoDBError;
    get(params: GetCommandInput): Promise<any>;
    put(params: PutCommandInput): Promise<any>;
    update(params: UpdateCommandInput): Promise<any>;
    delete(params: DeleteCommandInput): Promise<any>;
    query(params: QueryCommandInput): Promise<any>;
    scan(params: ScanCommandInput): Promise<any>;
    batchGet(params: BatchGetCommandInput): Promise<any>;
    batchWrite(params: BatchWriteCommandInput): Promise<any>;
}
declare const dynamoConnection: DynamoDBConnection;
export declare const connectDynamoDB: (options?: DynamoDBConnectionOptions) => Promise<void>;
export declare const disconnectDynamoDB: () => Promise<void>;
export declare const getDynamoDBStatus: () => {
    isConnected: boolean;
    region?: string;
    metrics: DynamoDBMetrics;
};
export declare const checkDynamoDBHealth: () => Promise<boolean>;
export declare const getDynamoDBClient: () => DynamoDBClient;
export declare const getDynamoDBDocumentClient: () => DynamoDBDocumentClient;
export declare const dynamoDBConnection: DynamoDBConnection;
export default dynamoConnection;
