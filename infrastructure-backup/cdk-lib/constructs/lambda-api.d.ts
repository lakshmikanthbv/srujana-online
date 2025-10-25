import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
interface DynamoDBTables {
    getTableArns(): string[];
}
/**
 * Configuration properties for the LambdaApi construct
 */
export interface LambdaApiProps {
    /**
     * The name of the Lambda function
     * @example 'srujana-online-api-prod'
     */
    readonly functionName: string;
    /**
     * Environment variables to pass to the Lambda function
     * Required variables: NODE_ENV, MONGODB_URI, JWT_SECRET
     */
    readonly environment: Record<string, string>;
    /**
     * S3 bucket for lyrics storage that the Lambda function needs access to
     */
    readonly lyricsS3Bucket: s3.Bucket;
    /**
     * DynamoDB tables that the Lambda function needs access to (optional)
     */
    readonly dynamoDBTables?: DynamoDBTables;
    /**
     * Optional Lambda function configuration
     */
    readonly lambdaConfig?: {
        /** Memory size in MB (default: 512) */
        readonly memorySize?: number;
        /** Timeout in seconds (default: 30) */
        readonly timeout?: number;
        /** Reserved concurrent executions (default: 5) */
        readonly reservedConcurrency?: number;
        /** Log retention in days (default: 30) */
        readonly logRetention?: logs.RetentionDays;
    };
    /**
     * Optional API Gateway configuration
     */
    readonly apiConfig?: {
        /** API name (default: derived from function name) */
        readonly apiName?: string;
        /** Stage name (default: 'prod') */
        readonly stageName?: string;
        /** Enable request/response logging (default: true) */
        readonly loggingEnabled?: boolean;
        /** Enable X-Ray tracing (default: false) */
        readonly tracingEnabled?: boolean;
        /** Throttling burst limit (default: 2000) */
        readonly throttlingBurstLimit?: number;
        /** Throttling rate limit (default: 1000) */
        readonly throttlingRateLimit?: number;
    };
}
/**
 * A construct that creates a Lambda function with API Gateway integration
 *
 * This construct combines AWS Lambda and API Gateway to create a serverless API
 * with proper security, monitoring, and error handling configurations.
 *
 * Features:
 * - Lambda function with configurable memory, timeout, and concurrency
 * - API Gateway with CORS, throttling, and custom error responses
 * - IAM roles with least privilege access
 * - CloudWatch logging and monitoring
 * - Dead letter queue for failed invocations
 * - Comprehensive error handling and validation
 *
 * @example
 * ```typescript
 * const api = new LambdaApi(this, 'MyApi', {
 *   functionName: 'my-api-function',
 *   environment: {
 *     NODE_ENV: 'production',
 *     DATABASE_URL: 'mongodb://...'
 *   },
 *   lyricsS3Bucket: myBucket
 * });
 * ```
 */
export declare class LambdaApi extends Construct {
    /** The Lambda function instance */
    readonly lambdaFunction: lambda.Function;
    /** The API Gateway REST API instance */
    readonly api: apigateway.RestApi;
    /** The CloudWatch log group for the Lambda function */
    readonly logGroup: logs.LogGroup;
    /** The IAM role used by the Lambda function */
    readonly lambdaRole: iam.Role;
    /** Store props for validation */
    private readonly props;
    constructor(scope: Construct, id: string, props: LambdaApiProps);
    /**
     * Gets the Lambda code source with build integration
     * @returns Lambda code asset
     */
    private getLambdaCode;
    /**
     * Validates that required environment variables are provided
     * @param environment - Environment variables to validate
     * @throws Error if required variables are missing
     */
    private validateEnvironmentVariables;
    /**
     * Adds a custom resource to the API Gateway
     * @param path - The resource path (e.g., 'users', 'songs')
     * @param methods - HTTP methods to support
     * @returns The created resource
     */
    addResource(path: string, methods?: string[]): apigateway.Resource;
    /**
     * Grants the Lambda function permission to access an S3 bucket
     * @param bucket - The S3 bucket to grant access to
     * @param actions - S3 actions to allow (default: read/write)
     */
    grantS3Access(bucket: s3.Bucket, actions?: string[]): void;
    /**
     * Gets the API Gateway URL for the specified stage
     * @param stage - The stage name (default: 'prod')
     * @returns The full API URL
     */
    getApiUrl(stage?: string): string;
    /**
     * Adds environment variables to the Lambda function
     * @param variables - Environment variables to add
     */
    addEnvironmentVariables(variables: Record<string, string>): void;
}
export {};
