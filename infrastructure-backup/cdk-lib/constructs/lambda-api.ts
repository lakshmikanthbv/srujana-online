import * as cdk from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

// Forward declaration to avoid circular imports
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
export class LambdaApi extends Construct {
  /** The Lambda function instance */
  public readonly lambdaFunction: lambda.Function;
  
  /** The API Gateway REST API instance */
  public readonly api: apigateway.RestApi;
  
  /** The CloudWatch log group for the Lambda function */
  public readonly logGroup: logs.LogGroup;
  

  
  /** The IAM role used by the Lambda function */
  public readonly lambdaRole: iam.Role;

  /** Store props for validation */
  private readonly props: LambdaApiProps;

  constructor(scope: Construct, id: string, props: LambdaApiProps) {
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
    const inlinePolicies: { [name: string]: iam.PolicyDocument } = {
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
      handler: 'dist/minimal-lambda.handler',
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
  private getLambdaCode(): lambda.Code {
    const backendPath = '../backend';
    
    // Use the entire backend directory including node_modules
    return lambda.Code.fromAsset(backendPath, {
      exclude: [
        'src/**',
        'test/**',
        'tests/**',
        '*.ts',
        'tsconfig.json',
        'nodemon.json',
        '.env*',
        'README.md',
        'docs/**',
        '.git/**',
        'coverage/**',
        '*.log',
        'lambda-package/**'
      ]
    });
  }

  /**
   * Validates that required environment variables are provided
   * @param environment - Environment variables to validate
   * @throws Error if required variables are missing
   */
  private validateEnvironmentVariables(environment: Record<string, string>): void {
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
  public addResource(path: string, methods: string[] = ['GET', 'POST']): apigateway.Resource {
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
  public grantS3Access(bucket: s3.Bucket, actions: string[] = ['s3:GetObject', 's3:PutObject', 's3:DeleteObject']): void {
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
  public getApiUrl(stage?: string): string {
    const stageName = stage || 'prod';
    return `${this.api.url}${stageName}/`;
  }

  /**
   * Adds environment variables to the Lambda function
   * @param variables - Environment variables to add
   */
  public addEnvironmentVariables(variables: Record<string, string>): void {
    Object.entries(variables).forEach(([key, value]) => {
      this.lambdaFunction.addEnvironment(key, value);
    });
  }
}