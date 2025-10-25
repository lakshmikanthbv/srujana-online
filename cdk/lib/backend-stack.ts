import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';
import { CostMonitoring } from './constructs/cost-monitoring';
import { DynamoDBTables } from './constructs/dynamodb-tables';
import { LambdaApi } from './constructs/lambda-api';

export interface StackConfig {
  environment: 'dev' | 'staging' | 'prod';
  region: 'ap-south-1';
  mongodbUri?: string; // Made optional for DynamoDB migration
  jwtSecret: string;
  domainName?: string;
  certificateArn?: string;
  // DynamoDB configuration
  enableDynamoDB?: boolean;
  freeTierOptimized?: boolean;
}

export interface BackendStackProps extends cdk.StackProps {
  config: StackConfig;
}

export class BackendStack extends cdk.Stack {
  public readonly apiUrl: string;
  public readonly lyricsS3Bucket: s3.Bucket;
  public readonly lambdaFunction: lambda.Function;
  public readonly dynamoDBTables?: DynamoDBTables;
  public readonly alertTopic: sns.Topic;
  public readonly costMonitoring?: CostMonitoring;

  constructor(scope: Construct, id: string, props: BackendStackProps) {
    super(scope, id, props);

    const { config } = props;
    
    // Simplified deployment - skip validation for now

    // Get frontend URL for CORS configuration
    const frontendUrl = config.environment === 'prod' 
      ? 'https://d1xfxjajhxm5gs.cloudfront.net'
      : 'http://localhost:3000';

    // Create SNS topic for cost alerts
    this.alertTopic = new sns.Topic(this, 'CostAlertTopic', {
      topicName: `srujana-cost-alerts-${config.environment}-${Date.now()}`,
      displayName: 'SrujanaOnline Cost Alerts'
    });

    // Create DynamoDB tables if enabled
    if (config.enableDynamoDB) {
      this.dynamoDBTables = new DynamoDBTables(this, 'DynamoDBTables', {
        environment: config.environment,
        freeTierOptimized: config.freeTierOptimized ?? true,
        alertTopic: this.alertTopic
      });

      // Create comprehensive cost monitoring
      this.costMonitoring = new CostMonitoring(this, 'CostMonitoring', {
        environment: config.environment,
        dynamoDBTables: this.dynamoDBTables,
        monthlyBudgetLimit: 10 // $10 monthly budget
      });
    }

    // S3 Bucket for lyrics storage with simplified configuration
    this.lyricsS3Bucket = new s3.Bucket(this, 'LyricsStorageBucket', {
      bucketName: `srujana-lyrics-${config.environment}-${this.account}-${Date.now()}`,
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy: config.environment === 'prod' 
        ? cdk.RemovalPolicy.RETAIN 
        : cdk.RemovalPolicy.DESTROY,
      // Simplified CORS configuration
      cors: [{
        allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT, s3.HttpMethods.POST],
        allowedOrigins: [frontendUrl],
        allowedHeaders: ['*']
      }]
    });

    // Prepare environment variables
    const lambdaEnvironment: Record<string, string> = {
      NODE_ENV: config.environment,
      JWT_SECRET: config.jwtSecret,
      CORS_ORIGIN: frontendUrl,
      LYRICS_BUCKET_NAME: this.lyricsS3Bucket.bucketName
    };

    // Add MongoDB URI if not using DynamoDB
    if (config.mongodbUri && !config.enableDynamoDB) {
      lambdaEnvironment.MONGODB_URI = config.mongodbUri;
    }

    // Add DynamoDB table names if enabled
    if (this.dynamoDBTables) {
      const tableNames = this.dynamoDBTables.getTableNames();
      lambdaEnvironment.DYNAMODB_SONGS_TABLE = tableNames.songs;
      lambdaEnvironment.DYNAMODB_USERS_TABLE = tableNames.users;
      lambdaEnvironment.DYNAMODB_CATEGORIES_TABLE = tableNames.categories;
      // Note: AWS_REGION is automatically available in Lambda runtime, no need to set it
    }

    // Lambda API construct with simplified configuration
    const lambdaApi = new LambdaApi(this, 'SrujanaOnlineApi', {
      functionName: `srujana-online-api-${config.environment}-${Date.now()}`,
      environment: lambdaEnvironment,
      lyricsS3Bucket: this.lyricsS3Bucket,
      dynamoDBTables: this.dynamoDBTables,
      // Simplified Lambda configuration
      lambdaConfig: {
        memorySize: 256,
        timeout: 30
      },
      // Simplified API Gateway configuration
      apiConfig: {
        throttlingBurstLimit: 1000,
        throttlingRateLimit: 500,
        loggingEnabled: true
      }
    });

    // Store reference to Lambda function
    this.lambdaFunction = lambdaApi.lambdaFunction;
    this.apiUrl = `${lambdaApi.api.url}api`;

    // Let AWS Lambda create log groups automatically to avoid conflicts

    // Stack Outputs
    new cdk.CfnOutput(this, 'ApiUrl', {
      value: this.apiUrl,
      description: 'API Gateway URL',
      exportName: `${id}-ApiUrl`
    });

    new cdk.CfnOutput(this, 'LyricsBucketName', {
      value: this.lyricsS3Bucket.bucketName,
      description: 'S3 Bucket for lyrics storage',
      exportName: `${id}-LyricsBucketName`
    });

    new cdk.CfnOutput(this, 'LambdaFunctionName', {
      value: this.lambdaFunction.functionName,
      description: 'Lambda function name',
      exportName: `${id}-LambdaFunctionName`
    });

    // DynamoDB outputs if enabled
    if (this.dynamoDBTables) {
      const tableNames = this.dynamoDBTables.getTableNames();
      
      new cdk.CfnOutput(this, 'DynamoDBSongsTable', {
        value: tableNames.songs,
        description: 'DynamoDB Songs table name',
        exportName: `${id}-DynamoDBSongsTable`
      });

      new cdk.CfnOutput(this, 'DynamoDBUsersTable', {
        value: tableNames.users,
        description: 'DynamoDB Users table name',
        exportName: `${id}-DynamoDBUsersTable`
      });

      new cdk.CfnOutput(this, 'DynamoDBCategoriesTable', {
        value: tableNames.categories,
        description: 'DynamoDB Categories table name',
        exportName: `${id}-DynamoDBCategoriesTable`
      });
    }

    new cdk.CfnOutput(this, 'AlertTopicArn', {
      value: this.alertTopic.topicArn,
      description: 'SNS topic for cost alerts',
      exportName: `${id}-AlertTopicArn`
    });

    // Cost monitoring outputs if enabled
    if (this.costMonitoring) {
      new cdk.CfnOutput(this, 'CostDashboardName', {
        value: this.costMonitoring.dashboard.dashboardName,
        description: 'CloudWatch dashboard for cost monitoring',
        exportName: `${id}-CostDashboardName`
      });

      new cdk.CfnOutput(this, 'BudgetName', {
        value: this.costMonitoring.budget.ref,
        description: 'AWS Budget for monthly cost tracking',
        exportName: `${id}-BudgetName`
      });
    }
  }
}