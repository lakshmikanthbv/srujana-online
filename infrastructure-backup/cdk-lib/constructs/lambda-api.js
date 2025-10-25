"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LambdaApi = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const apigateway = __importStar(require("aws-cdk-lib/aws-apigateway"));
const iam = __importStar(require("aws-cdk-lib/aws-iam"));
const lambda = __importStar(require("aws-cdk-lib/aws-lambda"));
const logs = __importStar(require("aws-cdk-lib/aws-logs"));
const constructs_1 = require("constructs");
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
class LambdaApi extends constructs_1.Construct {
    /** The Lambda function instance */
    lambdaFunction;
    /** The API Gateway REST API instance */
    api;
    /** The CloudWatch log group for the Lambda function */
    logGroup;
    /** The IAM role used by the Lambda function */
    lambdaRole;
    /** Store props for validation */
    props;
    constructor(scope, id, props) {
        super(scope, id);
        this.props = props;
        // Validate required environment variables first
        this.validateEnvironmentVariables(props.environment);
        // Extract configuration with defaults
        const lambdaConfig = {
            memorySize: props.lambdaConfig?.memorySize ?? 512,
            timeout: props.lambdaConfig?.timeout ?? 30,
            reservedConcurrency: props.lambdaConfig?.reservedConcurrency,
            logRetention: props.lambdaConfig?.logRetention ?? logs.RetentionDays.ONE_MONTH
        };
        const apiConfig = {
            apiName: props.apiConfig?.apiName ?? `${props.functionName}-api`,
            stageName: props.apiConfig?.stageName ?? 'prod',
            loggingEnabled: props.apiConfig?.loggingEnabled ?? false, // Disable logging by default
            tracingEnabled: props.apiConfig?.tracingEnabled ?? false,
            throttlingBurstLimit: props.apiConfig?.throttlingBurstLimit ?? 2000,
            throttlingRateLimit: props.apiConfig?.throttlingRateLimit ?? 1000
        };
        // Let AWS Lambda create the log group automatically to avoid conflicts
        // this.logGroup = new logs.LogGroup(this, 'LambdaLogGroup', {
        //   logGroupName: `/aws/lambda/${props.functionName}`,
        //   retention: logs.RetentionDays.ONE_WEEK,
        //   removalPolicy: cdk.RemovalPolicy.DESTROY
        // });
        // Dead letter queue removed for simplification
        // Create inline policies object
        const inlinePolicies = {
            S3Access: new iam.PolicyDocument({
                statements: [
                    new iam.PolicyStatement({
                        effect: iam.Effect.ALLOW,
                        actions: [
                            's3:GetObject',
                            's3:PutObject',
                            's3:DeleteObject'
                        ],
                        resources: [
                            props.lyricsS3Bucket.bucketArn,
                            `${props.lyricsS3Bucket.bucketArn}/*`
                        ]
                    })
                ]
            })
        };
        // Add DynamoDB permissions if tables are provided
        if (props.dynamoDBTables) {
            inlinePolicies.DynamoDBAccess = new iam.PolicyDocument({
                statements: [
                    new iam.PolicyStatement({
                        effect: iam.Effect.ALLOW,
                        actions: [
                            'dynamodb:GetItem',
                            'dynamodb:PutItem',
                            'dynamodb:UpdateItem',
                            'dynamodb:DeleteItem',
                            'dynamodb:Query',
                            'dynamodb:Scan',
                            'dynamodb:BatchGetItem',
                            'dynamodb:BatchWriteItem'
                        ],
                        resources: props.dynamoDBTables.getTableArns()
                    })
                ]
            });
        }
        // Simplified IAM Role for Lambda with minimal permissions
        this.lambdaRole = new iam.Role(this, 'LambdaExecutionRole', {
            assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
            managedPolicies: [
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole')
            ],
            inlinePolicies
        });
        // Simplified Lambda Function configuration
        this.lambdaFunction = new lambda.Function(this, 'ApiFunction', {
            functionName: props.functionName,
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'dist/lambda.handler',
            code: this.getLambdaCode(),
            environment: {
                ...props.environment,
                AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1'
            },
            role: this.lambdaRole,
            timeout: cdk.Duration.seconds(lambdaConfig.timeout),
            memorySize: lambdaConfig.memorySize,
            // logGroup: this.logGroup, // Let Lambda create it automatically
            description: `SrujanaOnline Backend API Lambda Function - ${props.environment.NODE_ENV}`,
            tracing: lambda.Tracing.DISABLED // Disable tracing for simplification
        });
        // Simplified API Gateway configuration
        this.api = new apigateway.RestApi(this, 'Api', {
            restApiName: apiConfig.apiName,
            description: 'SrujanaOnline Backend API',
            // Simplified CORS configuration
            defaultCorsPreflightOptions: {
                allowOrigins: [props.environment.CORS_ORIGIN || '*'],
                allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
                allowHeaders: ['Content-Type', 'Authorization'],
                allowCredentials: true
            },
            // Simplified deployment options
            deployOptions: {
                stageName: apiConfig.stageName,
                loggingLevel: apigateway.MethodLoggingLevel.OFF, // Disable logging to avoid CloudWatch role issues
                dataTraceEnabled: false,
                metricsEnabled: false, // Disable metrics to simplify
                throttlingBurstLimit: apiConfig.throttlingBurstLimit,
                throttlingRateLimit: apiConfig.throttlingRateLimit,
                tracingEnabled: false // Disable tracing for simplification
            },
            // Simplified endpoint configuration
            endpointConfiguration: {
                types: [apigateway.EndpointType.REGIONAL]
            }
        });
        // Add gateway responses for better error handling
        this.api.addGatewayResponse('4xxResponse', {
            type: apigateway.ResponseType.DEFAULT_4XX,
            responseHeaders: {
                'Access-Control-Allow-Origin': "'*'",
                'Access-Control-Allow-Headers': "'*'"
            },
            templates: {
                'application/json': JSON.stringify({
                    message: '$context.error.messageString',
                    requestId: '$context.requestId'
                })
            }
        });
        this.api.addGatewayResponse('5xxResponse', {
            type: apigateway.ResponseType.DEFAULT_5XX,
            responseHeaders: {
                'Access-Control-Allow-Origin': "'*'",
                'Access-Control-Allow-Headers': "'*'"
            },
            templates: {
                'application/json': JSON.stringify({
                    message: 'Internal Server Error',
                    requestId: '$context.requestId'
                })
            }
        });
        // Lambda Integration
        const lambdaIntegration = new apigateway.LambdaIntegration(this.lambdaFunction, {
            requestTemplates: { 'application/json': '{ "statusCode": "200" }' }
        });
        // Add proxy resource to handle all routes
        this.api.root.addProxy({
            defaultIntegration: lambdaIntegration,
            anyMethod: true
        });
        // Add health check endpoint
        const healthResource = this.api.root.addResource('health');
        healthResource.addMethod('GET', lambdaIntegration);
        // Grant API Gateway permission to invoke Lambda
        this.lambdaFunction.addPermission('ApiGatewayInvoke', {
            principal: new iam.ServicePrincipal('apigateway.amazonaws.com'),
            sourceArn: this.api.arnForExecuteApi()
        });
        // Add tags for resource management
        cdk.Tags.of(this).add('Component', 'LambdaApi');
        cdk.Tags.of(this).add('Environment', props.environment.NODE_ENV || 'unknown');
    }
    /**
     * Gets the Lambda code source with build integration
     * @returns Lambda code asset
     */
    getLambdaCode() {
        const backendPath = '../backend';
        // Use bundling to create a proper Lambda package
        return lambda.Code.fromAsset(backendPath, {
            bundling: {
                image: lambda.Runtime.NODEJS_18_X.bundlingImage,
                command: [
                    'bash', '-c', [
                        'echo "Building Lambda package..."',
                        'cp -r /asset-input/dist /asset-output/',
                        'cp /asset-input/package.json /asset-output/',
                        'cd /asset-output',
                        'npm ci --only=production --silent',
                        'echo "Lambda package built successfully"'
                    ].join(' && ')
                ]
            }
        });
    }
    /**
     * Validates that required environment variables are provided
     * @param environment - Environment variables to validate
     * @throws Error if required variables are missing
     */
    validateEnvironmentVariables(environment) {
        const requiredVars = ['NODE_ENV', 'JWT_SECRET'];
        // MongoDB URI is only required if DynamoDB tables are not provided
        if (!this.props.dynamoDBTables && !environment.MONGODB_URI) {
            requiredVars.push('MONGODB_URI');
        }
        const missingVars = requiredVars.filter(varName => !environment[varName]);
        if (missingVars.length > 0) {
            throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
        }
        // Validate NODE_ENV values
        const validEnvironments = ['dev', 'staging', 'prod'];
        if (!validEnvironments.includes(environment.NODE_ENV)) {
            throw new Error(`Invalid NODE_ENV value: ${environment.NODE_ENV}. Must be one of: ${validEnvironments.join(', ')}`);
        }
        // Validate MongoDB URI format (skip validation for CDK tokens and when using DynamoDB)
        if (environment.MONGODB_URI && !cdk.Token.isUnresolved(environment.MONGODB_URI)) {
            if (!environment.MONGODB_URI.startsWith('mongodb://') && !environment.MONGODB_URI.startsWith('mongodb+srv://')) {
                throw new Error(`MONGODB_URI must start with mongodb:// or mongodb+srv://. Got: ${environment.MONGODB_URI}`);
            }
        }
        // Validate JWT secret length (skip validation for CDK tokens)
        if (!cdk.Token.isUnresolved(environment.JWT_SECRET)) {
            if (environment.JWT_SECRET.length < 32) {
                throw new Error('JWT_SECRET must be at least 32 characters long for security');
            }
        }
    }
    /**
     * Adds a custom resource to the API Gateway
     * @param path - The resource path (e.g., 'users', 'songs')
     * @param methods - HTTP methods to support
     * @returns The created resource
     */
    addResource(path, methods = ['GET', 'POST']) {
        const resource = this.api.root.addResource(path);
        const integration = new apigateway.LambdaIntegration(this.lambdaFunction);
        methods.forEach(method => {
            resource.addMethod(method, integration);
        });
        return resource;
    }
    /**
     * Grants the Lambda function permission to access an S3 bucket
     * @param bucket - The S3 bucket to grant access to
     * @param actions - S3 actions to allow (default: read/write)
     */
    grantS3Access(bucket, actions = ['s3:GetObject', 's3:PutObject', 's3:DeleteObject']) {
        bucket.grantReadWrite(this.lambdaFunction);
        // Add specific permissions if needed
        this.lambdaRole.addToPolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: actions,
            resources: [bucket.bucketArn, `${bucket.bucketArn}/*`]
        }));
    }
    /**
     * Gets the API Gateway URL for the specified stage
     * @param stage - The stage name (default: 'prod')
     * @returns The full API URL
     */
    getApiUrl(stage) {
        const stageName = stage || 'prod';
        return `${this.api.url}${stageName}/`;
    }
    /**
     * Adds environment variables to the Lambda function
     * @param variables - Environment variables to add
     */
    addEnvironmentVariables(variables) {
        Object.entries(variables).forEach(([key, value]) => {
            this.lambdaFunction.addEnvironment(key, value);
        });
    }
}
exports.LambdaApi = LambdaApi;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibGFtYmRhLWFwaS5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImxhbWJkYS1hcGkudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxpREFBbUM7QUFDbkMsdUVBQXlEO0FBQ3pELHlEQUEyQztBQUMzQywrREFBaUQ7QUFDakQsMkRBQTZDO0FBRTdDLDJDQUF1QztBQWtFdkM7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7R0F5Qkc7QUFDSCxNQUFhLFNBQVUsU0FBUSxzQkFBUztJQUN0QyxtQ0FBbUM7SUFDbkIsY0FBYyxDQUFrQjtJQUVoRCx3Q0FBd0M7SUFDeEIsR0FBRyxDQUFxQjtJQUV4Qyx1REFBdUQ7SUFDdkMsUUFBUSxDQUFnQjtJQUl4QywrQ0FBK0M7SUFDL0IsVUFBVSxDQUFXO0lBRXJDLGlDQUFpQztJQUNoQixLQUFLLENBQWlCO0lBRXZDLFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBcUI7UUFDN0QsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLENBQUMsQ0FBQztRQUNqQixJQUFJLENBQUMsS0FBSyxHQUFHLEtBQUssQ0FBQztRQUVuQixnREFBZ0Q7UUFDaEQsSUFBSSxDQUFDLDRCQUE0QixDQUFDLEtBQUssQ0FBQyxXQUFXLENBQUMsQ0FBQztRQUVyRCxzQ0FBc0M7UUFDdEMsTUFBTSxZQUFZLEdBQUc7WUFDbkIsVUFBVSxFQUFFLEtBQUssQ0FBQyxZQUFZLEVBQUUsVUFBVSxJQUFJLEdBQUc7WUFDakQsT0FBTyxFQUFFLEtBQUssQ0FBQyxZQUFZLEVBQUUsT0FBTyxJQUFJLEVBQUU7WUFDMUMsbUJBQW1CLEVBQUUsS0FBSyxDQUFDLFlBQVksRUFBRSxtQkFBbUI7WUFDNUQsWUFBWSxFQUFFLEtBQUssQ0FBQyxZQUFZLEVBQUUsWUFBWSxJQUFJLElBQUksQ0FBQyxhQUFhLENBQUMsU0FBUztTQUMvRSxDQUFDO1FBRUYsTUFBTSxTQUFTLEdBQUc7WUFDaEIsT0FBTyxFQUFFLEtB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QyxXQUFXLENBQUMsSUFBSSxHQUFHLENBQUMsZUFBZSxDQUFDO1lBQ2xELE1BQU0sRUFBRSxHQUFHLENBQUMsTUFBTSxDQUFDLEtBQUs7WUFDeEIsT0FBTyxFQUFFLE9BQU87WUFDaEIsU0FBUyxFQUFFLENBQUMsTUFBTSxDQUFDLFNBQVMsRUFBRSxHQUFHLE1BQU0sQ0FBQyxTQUFTLElBQUksQ0FBQztTQUN2RCxDQUFDLENBQUMsQ0FBQztJQUNOLENBQUM7SUFJRDs7OztPQUlHO0lBQ0ksU0FBUyxDQUFDLEtBQWM7UUFDN0IsTUFBTSxTQUFTLEdBQUcsS0FBSyxJQUFJLE1BQU0sQ0FBQztRQUNsQyxPQUFPLEdBQUcsSUFBSSxDQUFDLEdBQUcsQ0FBQyxHQUFHLEdBQUcsU0FBUyxHQUFHLENBQUM7SUFDeEMsQ0FBQztJQUVEOzs7T0FHRztJQUNJLHVCQUF1QixDQUFDLFNBQWlDO1FBQzlELE1BQU0sQ0FBQyxPQUFPLENBQUMsU0FBUyxDQUFDLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQyxHQUFHLEVBQUUsS0FBSyxDQUFDLEVBQUUsRUFBRTtZQUNqRCxJQUFJLENBQUMsY0FBYyxDQUFDLGNBQWMsQ0FBQyxHQUFHLEVBQUUsS0FBSyxDQUFDLENBQUM7UUFDakQsQ0FBQyxDQUFDLENBQUM7SUFDTCxDQUFDO0NBQ0Y7QUFqVUQsOEJBaVVDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIGFwaWdhdGV3YXkgZnJvbSAnYXdzLWNkay1saWIvYXdzLWFwaWdhdGV3YXknO1xuaW1wb3J0ICogYXMgaWFtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1pYW0nO1xuaW1wb3J0ICogYXMgbGFtYmRhIGZyb20gJ2F3cy1jZGstbGliL2F3cy1sYW1iZGEnO1xuaW1wb3J0ICogYXMgbG9ncyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtbG9ncyc7XG5pbXBvcnQgKiBhcyBzMyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtczMnO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5cbi8vIEZvcndhcmQgZGVjbGFyYXRpb24gdG8gYXZvaWQgY2lyY3VsYXIgaW1wb3J0c1xuaW50ZXJmYWNlIER5bmFtb0RCVGFibGVzIHtcbiAgZ2V0VGFibGVBcm5zKCk6IHN0cmluZ1tdO1xufVxuXG4vKipcbiAqIENvbmZpZ3VyYXRpb24gcHJvcGVydGllcyBmb3IgdGhlIExhbWJkYUFwaSBjb25zdHJ1Y3RcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBMYW1iZGFBcGlQcm9wcyB7XG4gIC8qKlxuICAgKiBUaGUgbmFtZSBvZiB0aGUgTGFtYmRhIGZ1bmN0aW9uXG4gICAqIEBleGFtcGxlICdzcnVqYW5hLW9ubGluZS1hcGktcHJvZCdcbiAgICovXG4gIHJlYWRvbmx5IGZ1bmN0aW9uTmFtZTogc3RyaW5nO1xuXG4gIC8qKlxuICAgKiBFbnZpcm9ubWVudCB2YXJpYWJsZXMgdG8gcGFzcyB0byB0aGUgTGFtYmRhIGZ1bmN0aW9uXG4gICAqIFJlcXVpcmVkIHZhcmlhYmxlczogTk9ERV9FTlYsIE1PTkdPREJfVVJJLCBKV1RfU0VDUkVUXG4gICAqL1xuICByZWFkb25seSBlbnZpcm9ubWVudDogUmVjb3JkPHN0cmluZywgc3RyaW5nPjtcblxuICAvKipcbiAgICogUzMgYnVja2V0IGZvciBseXJpY3Mgc3RvcmFnZSB0aGF0IHRoZSBMYW1iZGEgZnVuY3Rpb24gbmVlZHMgYWNjZXNzIHRvXG4gICAqL1xuICByZWFkb25seSBseXJpY3NTM0J1Y2tldDogczMuQnVja2V0O1xuXG4gIC8qKlxuICAgKiBEeW5hbW9EQiB0YWJsZXMgdGhhdCB0aGUgTGFtYmRhIGZ1bmN0aW9uIG5lZWRzIGFjY2VzcyB0byAob3B0aW9uYWwpXG4gICAqL1xuICByZWFkb25seSBkeW5hbW9EQlRhYmxlcz86IER5bmFtb0RCVGFibGVzO1xuXG4gIC8qKlxuICAgKiBPcHRpb25hbCBMYW1iZGEgZnVuY3Rpb24gY29uZmlndXJhdGlvblxuICAgKi9cbiAgcmVhZG9ubHkgbGFtYmRhQ29uZmlnPzoge1xuICAgIC8qKiBNZW1vcnkgc2l6ZSBpbiBNQiAoZGVmYXVsdDogNTEyKSAqL1xuICAgIHJlYWRvbmx5IG1lbW9yeVNpemU/OiBudW1iZXI7XG4gICAgLyoqIFRpbWVvdXQgaW4gc2Vjb25kcyAoZGVmYXVsdDogMzApICovXG4gICAgcmVhZG9ubHkgdGltZW91dD86IG51bWJlcjtcbiAgICAvKiogUmVzZXJ2ZWQgY29uY3VycmVudCBleGVjdXRpb25zIChkZWZhdWx0OiA1KSAqL1xuICAgIHJlYWRvbmx5IHJlc2VydmVkQ29uY3VycmVuY3k/OiBudW1iZXI7XG4gICAgLyoqIExvZyByZXRlbnRpb24gaW4gZGF5cyAoZGVmYXVsdDogMzApICovXG4gICAgcmVhZG9ubHkgbG9nUmV0ZW50aW9uPzogbG9ncy5SZXRlbnRpb25EYXlzO1xuICB9O1xuXG4gIC8qKlxuICAgKiBPcHRpb25hbCBBUEkgR2F0ZXdheSBjb25maWd1cmF0aW9uXG4gICAqL1xuICByZWFkb25seSBhcGlDb25maWc/OiB7XG4gICAgLyoqIEFQSSBuYW1lIChkZWZhdWx0OiBkZXJpdmVkIGZyb20gZnVuY3Rpb24gbmFtZSkgKi9cbiAgICByZWFkb25seSBhcGlOYW1lPzogc3RyaW5nO1xuICAgIC8qKiBTdGFnZSBuYW1lIChkZWZhdWx0OiAncHJvZCcpICovXG4gICAgcmVhZG9ubHkgc3RhZ2VOYW1lPzogc3RyaW5nO1xuICAgIC8qKiBFbmFibGUgcmVxdWVzdC9yZXNwb25zZSBsb2dnaW5nIChkZWZhdWx0OiB0cnVlKSAqL1xuICAgIHJlYWRvbmx5IGxvZ2dpbmdFbmFibGVkPzogYm9vbGVhbjtcbiAgICAvKiogRW5hYmxlIFgtUmF5IHRyYWNpbmcgKGRlZmF1bHQ6IGZhbHNlKSAqL1xuICAgIHJlYWRvbmx5IHRyYWNpbmdFbmFibGVkPzogYm9vbGVhbjtcbiAgICAvKiogVGhyb3R0bGluZyBidXJzdCBsaW1pdCAoZGVmYXVsdDogMjAwMCkgKi9cbiAgICByZWFkb25seSB0aHJvdHRsaW5nQnVyc3RMaW1pdD86IG51bWJlcjtcbiAgICAvKiogVGhyb3R0bGluZyByYXRlIGxpbWl0IChkZWZhdWx0OiAxMDAwKSAqL1xuICAgIHJlYWRvbmx5IHRocm90dGxpbmdSYXRlTGltaXQ/OiBudW1iZXI7XG4gIH07XG59XG5cbi8qKlxuICogQSBjb25zdHJ1Y3QgdGhhdCBjcmVhdGVzIGEgTGFtYmRhIGZ1bmN0aW9uIHdpdGggQVBJIEdhdGV3YXkgaW50ZWdyYXRpb25cbiAqIFxuICogVGhpcyBjb25zdHJ1Y3QgY29tYmluZXMgQVdTIExhbWJkYSBhbmQgQVBJIEdhdGV3YXkgdG8gY3JlYXRlIGEgc2VydmVybGVzcyBBUElcbiAqIHdpdGggcHJvcGVyIHNlY3VyaXR5LCBtb25pdG9yaW5nLCBhbmQgZXJyb3IgaGFuZGxpbmcgY29uZmlndXJhdGlvbnMuXG4gKiBcbiAqIEZlYXR1cmVzOlxuICogLSBMYW1iZGEgZnVuY3Rpb24gd2l0aCBjb25maWd1cmFibGUgbWVtb3J5LCB0aW1lb3V0LCBhbmQgY29uY3VycmVuY3lcbiAqIC0gQVBJIEdhdGV3YXkgd2l0aCBDT1JTLCB0aHJvdHRsaW5nLCBhbmQgY3VzdG9tIGVycm9yIHJlc3BvbnNlc1xuICogLSBJQU0gcm9sZXMgd2l0aCBsZWFzdCBwcml2aWxlZ2UgYWNjZXNzXG4gKiAtIENsb3VkV2F0Y2ggbG9nZ2luZyBhbmQgbW9uaXRvcmluZ1xuICogLSBEZWFkIGxldHRlciBxdWV1ZSBmb3IgZmFpbGVkIGludm9jYXRpb25zXG4gKiAtIENvbXByZWhlbnNpdmUgZXJyb3IgaGFuZGxpbmcgYW5kIHZhbGlkYXRpb25cbiAqIFxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IGFwaSA9IG5ldyBMYW1iZGFBcGkodGhpcywgJ015QXBpJywge1xuICogICBmdW5jdGlvbk5hbWU6ICdteS1hcGktZnVuY3Rpb24nLFxuICogICBlbnZpcm9ubWVudDoge1xuICogICAgIE5PREVfRU5WOiAncHJvZHVjdGlvbicsXG4gKiAgICAgREFUQUJBU0VfVVJMOiAnbW9uZ29kYjovLy4uLidcbiAqICAgfSxcbiAqICAgbHlyaWNzUzNCdWNrZXQ6IG15QnVja2V0XG4gKiB9KTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgTGFtYmRhQXBpIGV4dGVuZHMgQ29uc3RydWN0IHtcbiAgLyoqIFRoZSBMYW1iZGEgZnVuY3Rpb24gaW5zdGFuY2UgKi9cbiAgcHVibGljIHJlYWRvbmx5IGxhbWJkYUZ1bmN0aW9uOiBsYW1iZGEuRnVuY3Rpb247XG4gIFxuICAvKiogVGhlIEFQSSBHYXRld2F5IFJFU1QgQVBJIGluc3RhbmNlICovXG4gIHB1YmxpYyByZWFkb25seSBhcGk6IGFwaWdhdGV3YXkuUmVzdEFwaTtcbiAgXG4gIC8qKiBUaGUgQ2xvdWRXYXRjaCBsb2cgZ3JvdXAgZm9yIHRoZSBMYW1iZGEgZnVuY3Rpb24gKi9cbiAgcHVibGljIHJlYWRvbmx5IGxvZ0dyb3VwOiBsb2dzLkxvZ0dyb3VwO1xuICBcblxuICBcbiAgLyoqIFRoZSBJQU0gcm9sZSB1c2VkIGJ5IHRoZSBMYW1iZGEgZnVuY3Rpb24gKi9cbiAgcHVibGljIHJlYWRvbmx5IGxhbWJkYVJvbGU6IGlhbS5Sb2xlO1xuXG4gIC8qKiBTdG9yZSBwcm9wcyBmb3IgdmFsaWRhdGlvbiAqL1xuICBwcml2YXRlIHJlYWRvbmx5IHByb3BzOiBMYW1iZGFBcGlQcm9wcztcblxuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wczogTGFtYmRhQXBpUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQpO1xuICAgIHRoaXMucHJvcHMgPSBwcm9wcztcblxuICAgIC8vIFZhbGlkYXRlIHJlcXVpcmVkIGVudmlyb25tZW50IHZhcmlhYmxlcyBmaXJzdFxuICAgIHRoaXMudmFsaWRhdGVFbnZpcm9ubWVudFZhcmlhYmxlcyhwcm9wcy5lbnZpcm9ubWVudCk7XG5cbiAgICAvLyBFeHRyYWN0IGNvbmZpZ3VyYXRpb24gd2l0aCBkZWZhdWx0c1xuICAgIGNvbnN0IGxhbWJkYUNvbmZpZyA9IHtcbiAgICAgIG1lbW9yeVNpemU6IHByb3BzLmxhbWJkYUNvbmZpZz8ubWVtb3J5U2l6ZSA/PyA1MTIsXG4gICAgICB0aW1lb3V0OiBwcm9wcy5sYW1iZGFDb25maWc/LnRpbWVvdXQgPz8gMzAsXG4gICAgICByZXNlcnZlZENvbmN1cnJlbmN5OiBwcm9wcy5sYW1iZGFDb25maWc/LnJlc2VydmVkQ29uY3VycmVuY3ksXG4gICAgICBsb2dSZXRlbnRpb246IHByb3BzLmxhbWJkYUNvbmZpZz8ubG9nUmV0ZW50aW9uID8/IGxvZ3MuUmV0ZW50aW9uRGF5cy5PTkVfTU9OVEhcbiAgICB9O1xuXG4gICAgY29uc3QgYXBpQ29uZmlnID0ge1xuICAgICAgYXBpTmFtZTogcHJvcHMuYXBpQ29uZmlnPy5hcGlOYW1lID8/IGAke3Byb3BzLmZ1bmN0aW9uTmFtZX0tYXBpYCxcbiAgICAgIHN0YWdlTmFtZTogcHJvcHMuYXBpQ29uZmlnPy5zdGFnZU5hbWUgPz8gJ3Byb2QnLFxuICAgICAgbG9nZ2luZ0VuYWJsZWQ6IHByb3BzLmFwaUNvbmZpZz8ubG9nZ2luZ0VuYWJsZWQgPz8gZmFsc2UsIC8vIERpc2FibGUgbG9nZ2luZyBieSBkZWZhdWx0XG4gICAgICB0cmFjaW5nRW5hYmxlZDogcHJvcHMuYXBpQ29uZmlnPy50cmFjaW5nRW5hYmxlZCA/PyBmYWxzZSxcbiAgICAgIHRocm90dGxpbmdCdXJzdExpbWl0OiBwcm9wcy5hcGlDb25maWc/LnRocm90dGxpbmdCdXJzdExpbWl0ID8/IDIwMDAsXG4gICAgICB0aHJvdHRsaW5nUmF0ZUxpbWl0OiBwcm9wcy5hcGlDb25maWc/LnRocm90dGxpbmdSYXRlTGltaXQgPz8gMTAwMFxuICAgIH07XG5cbiAgICAvLyBMZXQgQVdTIExhbWJkYSBjcmVhdGUgdGhlIGxvZyBncm91cCBhdXRvbWF0aWNhbGx5IHRvIGF2b2lkIGNvbmZsaWN0c1xuICAgIC8vIHRoaXMubG9nR3JvdXAgPSBuZXcgbG9ncy5Mb2dHcm91cCh0aGlzLCAnTGFtYmRhTG9nR3JvdXAnLCB7XG4gICAgLy8gICBsb2dHcm91cE5hbWU6IGAvYXdzL2xhbWJkYS8ke3Byb3BzLmZ1bmN0aW9uTmFtZX1gLFxuICAgIC8vICAgcmV0ZW50aW9uOiBsb2dzLlJldGVudGlvbkRheXMuT05FX1dFRUssXG4gICAgLy8gICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5ERVNUUk9ZXG4gICAgLy8gfSk7XG5cbiAgICAvLyBEZWFkIGxldHRlciBxdWV1ZSByZW1vdmVkIGZvciBzaW1wbGlmaWNhdGlvblxuXG4gICAgLy8gQ3JlYXRlIGlubGluZSBwb2xpY2llcyBvYmplY3RcbiAgICBjb25zdCBpbmxpbmVQb2xpY2llczogeyBbbmFtZTogc3RyaW5nXTogaWFtLlBvbGljeURvY3VtZW50IH0gPSB7XG4gICAgICBTM0FjY2VzczogbmV3IGlhbS5Qb2xpY3lEb2N1bWVudCh7XG4gICAgICAgIHN0YXRlbWVudHM6IFtcbiAgICAgICAgICBuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICAgICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICAgICAgICBhY3Rpb25zOiBbXG4gICAgICAgICAgICAgICdzMzpHZXRPYmplY3QnLFxuICAgICAgICAgICAgICAnczM6UHV0T2JqZWN0JyxcbiAgICAgICAgICAgICAgJ3MzOkRlbGV0ZU9iamVjdCdcbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICByZXNvdXJjZXM6IFtcbiAgICAgICAgICAgICAgcHJvcHMubHlyaWNzUzNCdWNrZXQuYnVja2V0QXJuLFxuICAgICAgICAgICAgICBgJHtwcm9wcy5seXJpY3NTM0J1Y2tldC5idWNrZXRBcm59LypgXG4gICAgICAgICAgICBdXG4gICAgICAgICAgfSlcbiAgICAgICAgXVxuICAgICAgfSlcbiAgICB9O1xuXG4gICAgLy8gQWRkIER5bmFtb0RCIHBlcm1pc3Npb25zIGlmIHRhYmxlcyBhcmUgcHJvdmlkZWRcbiAgICBpZiAocHJvcHMuZHluYW1vREJUYWJsZXMpIHtcbiAgICAgIGlubGluZVBvbGljaWVzLkR5bmFtb0RCQWNjZXNzID0gbmV3IGlhbS5Qb2xpY3lEb2N1bWVudCh7XG4gICAgICAgIHN0YXRlbWVudHM6IFtcbiAgICAgICAgICBuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICAgICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICAgICAgICBhY3Rpb25zOiBbXG4gICAgICAgICAgICAgICdkeW5hbW9kYjpHZXRJdGVtJyxcbiAgICAgICAgICAgICAgJ2R5bmFtb2RiOlB1dEl0ZW0nLFxuICAgICAgICAgICAgICAnZHluYW1vZGI6VXBkYXRlSXRlbScsXG4gICAgICAgICAgICAgICdkeW5hbW9kYjpEZWxldGVJdGVtJyxcbiAgICAgICAgICAgICAgJ2R5bmFtb2RiOlF1ZXJ5JyxcbiAgICAgICAgICAgICAgJ2R5bmFtb2RiOlNjYW4nLFxuICAgICAgICAgICAgICAnZHluYW1vZGI6QmF0Y2hHZXRJdGVtJyxcbiAgICAgICAgICAgICAgJ2R5bmFtb2RiOkJhdGNoV3JpdGVJdGVtJ1xuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIHJlc291cmNlczogcHJvcHMuZHluYW1vREJUYWJsZXMuZ2V0VGFibGVBcm5zKClcbiAgICAgICAgICB9KVxuICAgICAgICBdXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBTaW1wbGlmaWVkIElBTSBSb2xlIGZvciBMYW1iZGEgd2l0aCBtaW5pbWFsIHBlcm1pc3Npb25zXG4gICAgdGhpcy5sYW1iZGFSb2xlID0gbmV3IGlhbS5Sb2xlKHRoaXMsICdMYW1iZGFFeGVjdXRpb25Sb2xlJywge1xuICAgICAgYXNzdW1lZEJ5OiBuZXcgaWFtLlNlcnZpY2VQcmluY2lwYWwoJ2xhbWJkYS5hbWF6b25hd3MuY29tJyksXG4gICAgICBtYW5hZ2VkUG9saWNpZXM6IFtcbiAgICAgICAgaWFtLk1hbmFnZWRQb2xpY3kuZnJvbUF3c01hbmFnZWRQb2xpY3lOYW1lKCdzZXJ2aWNlLXJvbGUvQVdTTGFtYmRhQmFzaWNFeGVjdXRpb25Sb2xlJylcbiAgICAgIF0sXG4gICAgICBpbmxpbmVQb2xpY2llc1xuICAgIH0pO1xuXG4gICAgLy8gU2ltcGxpZmllZCBMYW1iZGEgRnVuY3Rpb24gY29uZmlndXJhdGlvblxuICAgIHRoaXMubGFtYmRhRnVuY3Rpb24gPSBuZXcgbGFtYmRhLkZ1bmN0aW9uKHRoaXMsICdBcGlGdW5jdGlvbicsIHtcbiAgICAgIGZ1bmN0aW9uTmFtZTogcHJvcHMuZnVuY3Rpb25OYW1lLFxuICAgICAgcnVudGltZTogbGFtYmRhLlJ1bnRpbWUuTk9ERUpTXzE4X1gsXG4gICAgICBoYW5kbGVyOiAnZGlzdC9sYW1iZGEuaGFuZGxlcicsXG4gICAgICBjb2RlOiB0aGlzLmdldExhbWJkYUNvZGUoKSxcbiAgICAgIGVudmlyb25tZW50OiB7XG4gICAgICAgIC4uLnByb3BzLmVudmlyb25tZW50LFxuICAgICAgICBBV1NfTk9ERUpTX0NPTk5FQ1RJT05fUkVVU0VfRU5BQkxFRDogJzEnXG4gICAgICB9LFxuICAgICAgcm9sZTogdGhpcy5sYW1iZGFSb2xlLFxuICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLnNlY29uZHMobGFtYmRhQ29uZmlnLnRpbWVvdXQpLFxuICAgICAgbWVtb3J5U2l6ZTogbGFtYmRhQ29uZmlnLm1lbW9yeVNpemUsXG4gICAgICAvLyBsb2dHcm91cDogdGhpcy5sb2dHcm91cCwgLy8gTGV0IExhbWJkYSBjcmVhdGUgaXQgYXV0b21hdGljYWxseVxuICAgICAgZGVzY3JpcHRpb246IGBTcnVqYW5hT25saW5lIEJhY2tlbmQgQVBJIExhbWJkYSBGdW5jdGlvbiAtICR7cHJvcHMuZW52aXJvbm1lbnQuTk9ERV9FTlZ9YCxcbiAgICAgIHRyYWNpbmc6IGxhbWJkYS5UcmFjaW5nLkRJU0FCTEVEIC8vIERpc2FibGUgdHJhY2luZyBmb3Igc2ltcGxpZmljYXRpb25cbiAgICB9KTtcblxuICAgIC8vIFNpbXBsaWZpZWQgQVBJIEdhdGV3YXkgY29uZmlndXJhdGlvblxuICAgIHRoaXMuYXBpID0gbmV3IGFwaWdhdGV3YXkuUmVzdEFwaSh0aGlzLCAnQXBpJywge1xuICAgICAgcmVzdEFwaU5hbWU6IGFwaUNvbmZpZy5hcGlOYW1lLFxuICAgICAgZGVzY3JpcHRpb246ICdTcnVqYW5hT25saW5lIEJhY2tlbmQgQVBJJyxcbiAgICAgIC8vIFNpbXBsaWZpZWQgQ09SUyBjb25maWd1cmF0aW9uXG4gICAgICBkZWZhdWx0Q29yc1ByZWZsaWdodE9wdGlvbnM6IHtcbiAgICAgICAgYWxsb3dPcmlnaW5zOiBbcHJvcHMuZW52aXJvbm1lbnQuQ09SU19PUklHSU4gfHwgJyonXSxcbiAgICAgICAgYWxsb3dNZXRob2RzOiBbJ0dFVCcsICdQT1NUJywgJ1BVVCcsICdERUxFVEUnLCAnT1BUSU9OUyddLFxuICAgICAgICBhbGxvd0hlYWRlcnM6IFsnQ29udGVudC1UeXBlJywgJ0F1dGhvcml6YXRpb24nXSxcbiAgICAgICAgYWxsb3dDcmVkZW50aWFsczogdHJ1ZVxuICAgICAgfSxcbiAgICAgIC8vIFNpbXBsaWZpZWQgZGVwbG95bWVudCBvcHRpb25zXG4gICAgICBkZXBsb3lPcHRpb25zOiB7XG4gICAgICAgIHN0YWdlTmFtZTogYXBpQ29uZmlnLnN0YWdlTmFtZSxcbiAgICAgICAgbG9nZ2luZ0xldmVsOiBhcGlnYXRld2F5Lk1ldGhvZExvZ2dpbmdMZXZlbC5PRkYsIC8vIERpc2FibGUgbG9nZ2luZyB0byBhdm9pZCBDbG91ZFdhdGNoIHJvbGUgaXNzdWVzXG4gICAgICAgIGRhdGFUcmFjZUVuYWJsZWQ6IGZhbHNlLFxuICAgICAgICBtZXRyaWNzRW5hYmxlZDogZmFsc2UsIC8vIERpc2FibGUgbWV0cmljcyB0byBzaW1wbGlmeVxuICAgICAgICB0aHJvdHRsaW5nQnVyc3RMaW1pdDogYXBpQ29uZmlnLnRocm90dGxpbmdCdXJzdExpbWl0LFxuICAgICAgICB0aHJvdHRsaW5nUmF0ZUxpbWl0OiBhcGlDb25maWcudGhyb3R0bGluZ1JhdGVMaW1pdCxcbiAgICAgICAgdHJhY2luZ0VuYWJsZWQ6IGZhbHNlIC8vIERpc2FibGUgdHJhY2luZyBmb3Igc2ltcGxpZmljYXRpb25cbiAgICAgIH0sXG4gICAgICAvLyBTaW1wbGlmaWVkIGVuZHBvaW50IGNvbmZpZ3VyYXRpb25cbiAgICAgIGVuZHBvaW50Q29uZmlndXJhdGlvbjoge1xuICAgICAgICB0eXBlczogW2FwaWdhdGV3YXkuRW5kcG9pbnRUeXBlLlJFR0lPTkFMXVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gQWRkIGdhdGV3YXkgcmVzcG9uc2VzIGZvciBiZXR0ZXIgZXJyb3IgaGFuZGxpbmdcbiAgICB0aGlzLmFwaS5hZGRHYXRld2F5UmVzcG9uc2UoJzR4eFJlc3BvbnNlJywge1xuICAgICAgdHlwZTogYXBpZ2F0ZXdheS5SZXNwb25zZVR5cGUuREVGQVVMVF80WFgsXG4gICAgICByZXNwb25zZUhlYWRlcnM6IHtcbiAgICAgICAgJ0FjY2Vzcy1Db250cm9sLUFsbG93LU9yaWdpbic6IFwiJyonXCIsXG4gICAgICAgICdBY2Nlc3MtQ29udHJvbC1BbGxvdy1IZWFkZXJzJzogXCInKidcIlxuICAgICAgfSxcbiAgICAgIHRlbXBsYXRlczoge1xuICAgICAgICAnYXBwbGljYXRpb24vanNvbic6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICBtZXNzYWdlOiAnJGNvbnRleHQuZXJyb3IubWVzc2FnZVN0cmluZycsXG4gICAgICAgICAgcmVxdWVzdElkOiAnJGNvbnRleHQucmVxdWVzdElkJ1xuICAgICAgICB9KVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5hcGkuYWRkR2F0ZXdheVJlc3BvbnNlKCc1eHhSZXNwb25zZScsIHtcbiAgICAgIHR5cGU6IGFwaWdhdGV3YXkuUmVzcG9uc2VUeXBlLkRFRkFVTFRfNVhYLFxuICAgICAgcmVzcG9uc2VIZWFkZXJzOiB7XG4gICAgICAgICdBY2Nlc3MtQ29udHJvbC1BbGxvdy1PcmlnaW4nOiBcIicqJ1wiLFxuICAgICAgICAnQWNjZXNzLUNvbnRyb2wtQWxsb3ctSGVhZGVycyc6IFwiJyonXCJcbiAgICAgIH0sXG4gICAgICB0ZW1wbGF0ZXM6IHtcbiAgICAgICAgJ2FwcGxpY2F0aW9uL2pzb24nOiBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgbWVzc2FnZTogJ0ludGVybmFsIFNlcnZlciBFcnJvcicsXG4gICAgICAgICAgcmVxdWVzdElkOiAnJGNvbnRleHQucmVxdWVzdElkJ1xuICAgICAgICB9KVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gTGFtYmRhIEludGVncmF0aW9uXG4gICAgY29uc3QgbGFtYmRhSW50ZWdyYXRpb24gPSBuZXcgYXBpZ2F0ZXdheS5MYW1iZGFJbnRlZ3JhdGlvbih0aGlzLmxhbWJkYUZ1bmN0aW9uLCB7XG4gICAgICByZXF1ZXN0VGVtcGxhdGVzOiB7ICdhcHBsaWNhdGlvbi9qc29uJzogJ3sgXCJzdGF0dXNDb2RlXCI6IFwiMjAwXCIgfScgfVxuICAgIH0pO1xuXG4gICAgLy8gQWRkIHByb3h5IHJlc291cmNlIHRvIGhhbmRsZSBhbGwgcm91dGVzXG4gICAgdGhpcy5hcGkucm9vdC5hZGRQcm94eSh7XG4gICAgICBkZWZhdWx0SW50ZWdyYXRpb246IGxhbWJkYUludGVncmF0aW9uLFxuICAgICAgYW55TWV0aG9kOiB0cnVlXG4gICAgfSk7XG5cbiAgICAvLyBBZGQgaGVhbHRoIGNoZWNrIGVuZHBvaW50XG4gICAgY29uc3QgaGVhbHRoUmVzb3VyY2UgPSB0aGlzLmFwaS5yb290LmFkZFJlc291cmNlKCdoZWFsdGgnKTtcbiAgICBoZWFsdGhSZXNvdXJjZS5hZGRNZXRob2QoJ0dFVCcsIGxhbWJkYUludGVncmF0aW9uKTtcblxuICAgIC8vIEdyYW50IEFQSSBHYXRld2F5IHBlcm1pc3Npb24gdG8gaW52b2tlIExhbWJkYVxuICAgIHRoaXMubGFtYmRhRnVuY3Rpb24uYWRkUGVybWlzc2lvbignQXBpR2F0ZXdheUludm9rZScsIHtcbiAgICAgIHByaW5jaXBhbDogbmV3IGlhbS5TZXJ2aWNlUHJpbmNpcGFsKCdhcGlnYXRld2F5LmFtYXpvbmF3cy5jb20nKSxcbiAgICAgIHNvdXJjZUFybjogdGhpcy5hcGkuYXJuRm9yRXhlY3V0ZUFwaSgpXG4gICAgfSk7XG5cbiAgICAvLyBBZGQgdGFncyBmb3IgcmVzb3VyY2UgbWFuYWdlbWVudFxuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnQ29tcG9uZW50JywgJ0xhbWJkYUFwaScpO1xuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnRW52aXJvbm1lbnQnLCBwcm9wcy5lbnZpcm9ubWVudC5OT0RFX0VOViB8fCAndW5rbm93bicpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIExhbWJkYSBjb2RlIHNvdXJjZSB3aXRoIGJ1aWxkIGludGVncmF0aW9uXG4gICAqIEByZXR1cm5zIExhbWJkYSBjb2RlIGFzc2V0XG4gICAqL1xuICBwcml2YXRlIGdldExhbWJkYUNvZGUoKTogbGFtYmRhLkNvZGUge1xuICAgIGNvbnN0IGJhY2tlbmRQYXRoID0gJy4uL2JhY2tlbmQnO1xuICAgIFxuICAgIC8vIFVzZSBidW5kbGluZyB0byBjcmVhdGUgYSBwcm9wZXIgTGFtYmRhIHBhY2thZ2VcbiAgICByZXR1cm4gbGFtYmRhLkNvZGUuZnJvbUFzc2V0KGJhY2tlbmRQYXRoLCB7XG4gICAgICBidW5kbGluZzoge1xuICAgICAgICBpbWFnZTogbGFtYmRhLlJ1bnRpbWUuTk9ERUpTXzE4X1guYnVuZGxpbmdJbWFnZSxcbiAgICAgICAgY29tbWFuZDogW1xuICAgICAgICAgICdiYXNoJywgJy1jJywgW1xuICAgICAgICAgICAgJ2VjaG8gXCJCdWlsZGluZyBMYW1iZGEgcGFja2FnZS4uLlwiJyxcbiAgICAgICAgICAgICdjcCAtciAvYXNzZXQtaW5wdXQvZGlzdCAvYXNzZXQtb3V0cHV0LycsXG4gICAgICAgICAgICAnY3AgL2Fzc2V0LWlucHV0L3BhY2thZ2UuanNvbiAvYXNzZXQtb3V0cHV0LycsXG4gICAgICAgICAgICAnY2QgL2Fzc2V0LW91dHB1dCcsXG4gICAgICAgICAgICAnbnBtIGNpIC0tb25seT1wcm9kdWN0aW9uIC0tc2lsZW50JyxcbiAgICAgICAgICAgICdlY2hvIFwiTGFtYmRhIHBhY2thZ2UgYnVpbHQgc3VjY2Vzc2Z1bGx5XCInXG4gICAgICAgICAgXS5qb2luKCcgJiYgJylcbiAgICAgICAgXVxuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIFZhbGlkYXRlcyB0aGF0IHJlcXVpcmVkIGVudmlyb25tZW50IHZhcmlhYmxlcyBhcmUgcHJvdmlkZWRcbiAgICogQHBhcmFtIGVudmlyb25tZW50IC0gRW52aXJvbm1lbnQgdmFyaWFibGVzIHRvIHZhbGlkYXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgcmVxdWlyZWQgdmFyaWFibGVzIGFyZSBtaXNzaW5nXG4gICAqL1xuICBwcml2YXRlIHZhbGlkYXRlRW52aXJvbm1lbnRWYXJpYWJsZXMoZW52aXJvbm1lbnQ6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4pOiB2b2lkIHtcbiAgICBjb25zdCByZXF1aXJlZFZhcnMgPSBbJ05PREVfRU5WJywgJ0pXVF9TRUNSRVQnXTtcbiAgICBcbiAgICAvLyBNb25nb0RCIFVSSSBpcyBvbmx5IHJlcXVpcmVkIGlmIER5bmFtb0RCIHRhYmxlcyBhcmUgbm90IHByb3ZpZGVkXG4gICAgaWYgKCF0aGlzLnByb3BzLmR5bmFtb0RCVGFibGVzICYmICFlbnZpcm9ubWVudC5NT05HT0RCX1VSSSkge1xuICAgICAgcmVxdWlyZWRWYXJzLnB1c2goJ01PTkdPREJfVVJJJyk7XG4gICAgfVxuICAgIFxuICAgIGNvbnN0IG1pc3NpbmdWYXJzID0gcmVxdWlyZWRWYXJzLmZpbHRlcih2YXJOYW1lID0+ICFlbnZpcm9ubWVudFt2YXJOYW1lXSk7XG4gICAgXG4gICAgaWYgKG1pc3NpbmdWYXJzLmxlbmd0aCA+IDApIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgTWlzc2luZyByZXF1aXJlZCBlbnZpcm9ubWVudCB2YXJpYWJsZXM6ICR7bWlzc2luZ1ZhcnMuam9pbignLCAnKX1gKTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBOT0RFX0VOViB2YWx1ZXNcbiAgICBjb25zdCB2YWxpZEVudmlyb25tZW50cyA9IFsnZGV2JywgJ3N0YWdpbmcnLCAncHJvZCddO1xuICAgIGlmICghdmFsaWRFbnZpcm9ubWVudHMuaW5jbHVkZXMoZW52aXJvbm1lbnQuTk9ERV9FTlYpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYEludmFsaWQgTk9ERV9FTlYgdmFsdWU6ICR7ZW52aXJvbm1lbnQuTk9ERV9FTlZ9LiBNdXN0IGJlIG9uZSBvZjogJHt2YWxpZEVudmlyb25tZW50cy5qb2luKCcsICcpfWApO1xuICAgIH1cblxuICAgIC8vIFZhbGlkYXRlIE1vbmdvREIgVVJJIGZvcm1hdCAoc2tpcCB2YWxpZGF0aW9uIGZvciBDREsgdG9rZW5zIGFuZCB3aGVuIHVzaW5nIER5bmFtb0RCKVxuICAgIGlmIChlbnZpcm9ubWVudC5NT05HT0RCX1VSSSAmJiAhY2RrLlRva2VuLmlzVW5yZXNvbHZlZChlbnZpcm9ubWVudC5NT05HT0RCX1VSSSkpIHtcbiAgICAgIGlmICghZW52aXJvbm1lbnQuTU9OR09EQl9VUkkuc3RhcnRzV2l0aCgnbW9uZ29kYjovLycpICYmICFlbnZpcm9ubWVudC5NT05HT0RCX1VSSS5zdGFydHNXaXRoKCdtb25nb2RiK3NydjovLycpKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgTU9OR09EQl9VUkkgbXVzdCBzdGFydCB3aXRoIG1vbmdvZGI6Ly8gb3IgbW9uZ29kYitzcnY6Ly8uIEdvdDogJHtlbnZpcm9ubWVudC5NT05HT0RCX1VSSX1gKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBKV1Qgc2VjcmV0IGxlbmd0aCAoc2tpcCB2YWxpZGF0aW9uIGZvciBDREsgdG9rZW5zKVxuICAgIGlmICghY2RrLlRva2VuLmlzVW5yZXNvbHZlZChlbnZpcm9ubWVudC5KV1RfU0VDUkVUKSkge1xuICAgICAgaWYgKGVudmlyb25tZW50LkpXVF9TRUNSRVQubGVuZ3RoIDwgMzIpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdKV1RfU0VDUkVUIG11c3QgYmUgYXQgbGVhc3QgMzIgY2hhcmFjdGVycyBsb25nIGZvciBzZWN1cml0eScpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBZGRzIGEgY3VzdG9tIHJlc291cmNlIHRvIHRoZSBBUEkgR2F0ZXdheVxuICAgKiBAcGFyYW0gcGF0aCAtIFRoZSByZXNvdXJjZSBwYXRoIChlLmcuLCAndXNlcnMnLCAnc29uZ3MnKVxuICAgKiBAcGFyYW0gbWV0aG9kcyAtIEhUVFAgbWV0aG9kcyB0byBzdXBwb3J0XG4gICAqIEByZXR1cm5zIFRoZSBjcmVhdGVkIHJlc291cmNlXG4gICAqL1xuICBwdWJsaWMgYWRkUmVzb3VyY2UocGF0aDogc3RyaW5nLCBtZXRob2RzOiBzdHJpbmdbXSA9IFsnR0VUJywgJ1BPU1QnXSk6IGFwaWdhdGV3YXkuUmVzb3VyY2Uge1xuICAgIGNvbnN0IHJlc291cmNlID0gdGhpcy5hcGkucm9vdC5hZGRSZXNvdXJjZShwYXRoKTtcbiAgICBjb25zdCBpbnRlZ3JhdGlvbiA9IG5ldyBhcGlnYXRld2F5LkxhbWJkYUludGVncmF0aW9uKHRoaXMubGFtYmRhRnVuY3Rpb24pO1xuXG4gICAgbWV0aG9kcy5mb3JFYWNoKG1ldGhvZCA9PiB7XG4gICAgICByZXNvdXJjZS5hZGRNZXRob2QobWV0aG9kLCBpbnRlZ3JhdGlvbik7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gcmVzb3VyY2U7XG4gIH1cblxuICAvKipcbiAgICogR3JhbnRzIHRoZSBMYW1iZGEgZnVuY3Rpb24gcGVybWlzc2lvbiB0byBhY2Nlc3MgYW4gUzMgYnVja2V0XG4gICAqIEBwYXJhbSBidWNrZXQgLSBUaGUgUzMgYnVja2V0IHRvIGdyYW50IGFjY2VzcyB0b1xuICAgKiBAcGFyYW0gYWN0aW9ucyAtIFMzIGFjdGlvbnMgdG8gYWxsb3cgKGRlZmF1bHQ6IHJlYWQvd3JpdGUpXG4gICAqL1xuICBwdWJsaWMgZ3JhbnRTM0FjY2VzcyhidWNrZXQ6IHMzLkJ1Y2tldCwgYWN0aW9uczogc3RyaW5nW10gPSBbJ3MzOkdldE9iamVjdCcsICdzMzpQdXRPYmplY3QnLCAnczM6RGVsZXRlT2JqZWN0J10pOiB2b2lkIHtcbiAgICBidWNrZXQuZ3JhbnRSZWFkV3JpdGUodGhpcy5sYW1iZGFGdW5jdGlvbik7XG4gICAgXG4gICAgLy8gQWRkIHNwZWNpZmljIHBlcm1pc3Npb25zIGlmIG5lZWRlZFxuICAgIHRoaXMubGFtYmRhUm9sZS5hZGRUb1BvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICBhY3Rpb25zOiBhY3Rpb25zLFxuICAgICAgcmVzb3VyY2VzOiBbYnVja2V0LmJ1Y2tldEFybiwgYCR7YnVja2V0LmJ1Y2tldEFybn0vKmBdXG4gICAgfSkpO1xuICB9XG5cblxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBBUEkgR2F0ZXdheSBVUkwgZm9yIHRoZSBzcGVjaWZpZWQgc3RhZ2VcbiAgICogQHBhcmFtIHN0YWdlIC0gVGhlIHN0YWdlIG5hbWUgKGRlZmF1bHQ6ICdwcm9kJylcbiAgICogQHJldHVybnMgVGhlIGZ1bGwgQVBJIFVSTFxuICAgKi9cbiAgcHVibGljIGdldEFwaVVybChzdGFnZT86IHN0cmluZyk6IHN0cmluZyB7XG4gICAgY29uc3Qgc3RhZ2VOYW1lID0gc3RhZ2UgfHwgJ3Byb2QnO1xuICAgIHJldHVybiBgJHt0aGlzLmFwaS51cmx9JHtzdGFnZU5hbWV9L2A7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBlbnZpcm9ubWVudCB2YXJpYWJsZXMgdG8gdGhlIExhbWJkYSBmdW5jdGlvblxuICAgKiBAcGFyYW0gdmFyaWFibGVzIC0gRW52aXJvbm1lbnQgdmFyaWFibGVzIHRvIGFkZFxuICAgKi9cbiAgcHVibGljIGFkZEVudmlyb25tZW50VmFyaWFibGVzKHZhcmlhYmxlczogUmVjb3JkPHN0cmluZywgc3RyaW5nPik6IHZvaWQge1xuICAgIE9iamVjdC5lbnRyaWVzKHZhcmlhYmxlcykuZm9yRWFjaCgoW2tleSwgdmFsdWVdKSA9PiB7XG4gICAgICB0aGlzLmxhbWJkYUZ1bmN0aW9uLmFkZEVudmlyb25tZW50KGtleSwgdmFsdWUpO1xuICAgIH0pO1xuICB9XG59Il19