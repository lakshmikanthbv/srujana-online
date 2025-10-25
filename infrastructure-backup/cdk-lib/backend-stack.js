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
exports.BackendStack = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const s3 = __importStar(require("aws-cdk-lib/aws-s3"));
const sns = __importStar(require("aws-cdk-lib/aws-sns"));
const cost_monitoring_1 = require("./constructs/cost-monitoring");
const dynamodb_tables_1 = require("./constructs/dynamodb-tables");
const lambda_api_1 = require("./constructs/lambda-api");
class BackendStack extends cdk.Stack {
    apiUrl;
    lyricsS3Bucket;
    lambdaFunction;
    dynamoDBTables;
    alertTopic;
    costMonitoring;
    constructor(scope, id, props) {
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
            this.dynamoDBTables = new dynamodb_tables_1.DynamoDBTables(this, 'DynamoDBTables', {
                environment: config.environment,
                freeTierOptimized: config.freeTierOptimized ?? true,
                alertTopic: this.alertTopic
            });
            // Create comprehensive cost monitoring
            this.costMonitoring = new cost_monitoring_1.CostMonitoring(this, 'CostMonitoring', {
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
        const lambdaEnvironment = {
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
        const lambdaApi = new lambda_api_1.LambdaApi(this, 'SrujanaOnlineApi', {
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
        this.apiUrl = lambdaApi.api.url;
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
exports.BackendStack = BackendStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiYmFja2VuZC1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImJhY2tlbmQtc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxpREFBbUM7QUFFbkMsdURBQXlDO0FBQ3pDLHlEQUEyQztBQUUzQyxrRUFBOEQ7QUFDOUQsa0VBQThEO0FBQzlELHdEQUFvRDtBQWtCcEQsTUFBYSxZQUFhLFNBQVEsR0FBRyxDQUFDLEtBQUs7SUFDekIsTUFBTSxDQUFTO0lBQ2YsY0FBYyxDQUFZO0lBQzFCLGNBQWMsQ0FBa0I7SUFDaEMsY0FBYyxDQUFrQjtJQUNoQyxVQUFVLENBQVk7SUFDdEIsY0FBYyxDQUFrQjtJQUVoRCxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQXdCO1FBQ2hFLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLE1BQU0sRUFBRSxNQUFNLEVBQUUsR0FBRyxLQUFLLENBQUM7UUFFekIsa0RBQWtEO1FBRWxELDBDQUEwQztRQUMxQyxNQUFNLFdBQVcsR0FBRyxNQUFNLENBQUMsV0FBVyxLQUFLLE1BQU07WUFDL0MsQ0FBQyxDQUFDLHVDQUF1QztZQUN6QyxDQUFDLENBQUMsdUJBQXVCLENBQUM7UUFFNUIsbUNBQW1DO1FBQ25DLElBQUksQ0FBQyxVQUFVLEdBQUcsSUFBSSxHQUFHLENBQUMsS0FBSyxDQUFDLElBQUksRUFBRSxnQkFBZ0IsRUFBRTtZQUN0RCxTQUFTLEVBQUUsdUJBQXVCLE1BQU0sQ0FBQyxXQUFXLElBQUksSUFBSSxDQUFDLEdBQUcsRUFBRSxFQUFFO1lBQ3BFLFdBQVcsRUFBRSwyQkFBMkI7U0FDekMsQ0FBQyxDQUFDO1FBRUgsb0NBQW9DO1FBQ3BDLElBQUksTUFBTSxDQUFDLGNBQWMsRUFBRSxDQUFDO1lBQzFCLElBQUksQ0FBQyxjQUFjLEdBQUcsSUFBSSxnQ0FBYyxDQUFDLElBQUksRUFBRSxnQkFBZ0Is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WSxFQUFFO2dCQUNwQyxLQUFLLEVBQUUsSUFBSSxDQUFDLGNBQWMsQ0FBQyxNQUFNLENBQUMsR0FBRztnQkFDckMsV0FBVyxFQUFFLHNDQUFzQztnQkFDbkQsVUFBVSxFQUFFLEdBQUcsRUFBRSxhQUFhO2FBQy9CLENBQUMsQ0FBQztRQUNMLENBQUM7SUFDSCxDQUFDO0NBQ0Y7QUF4S0Qsb0NBd0tDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIGxhbWJkYSBmcm9tICdhd3MtY2RrLWxpYi9hd3MtbGFtYmRhJztcbmltcG9ydCAqIGFzIHMzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zMyc7XG5pbXBvcnQgKiBhcyBzbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNucyc7XG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcbmltcG9ydCB7IENvc3RNb25pdG9yaW5nIH0gZnJvbSAnLi9jb25zdHJ1Y3RzL2Nvc3QtbW9uaXRvcmluZyc7XG5pbXBvcnQgeyBEeW5hbW9EQlRhYmxlcyB9IGZyb20gJy4vY29uc3RydWN0cy9keW5hbW9kYi10YWJsZXMnO1xuaW1wb3J0IHsgTGFtYmRhQXBpIH0gZnJvbSAnLi9jb25zdHJ1Y3RzL2xhbWJkYS1hcGknO1xuXG5leHBvcnQgaW50ZXJmYWNlIFN0YWNrQ29uZmlnIHtcbiAgZW52aXJvbm1lbnQ6ICdkZXYnIHwgJ3N0YWdpbmcnIHwgJ3Byb2QnO1xuICByZWdpb246ICdhcC1zb3V0aC0xJztcbiAgbW9uZ29kYlVyaT86IHN0cmluZzsgLy8gTWFkZSBvcHRpb25hbCBmb3IgRHluYW1vREIgbWlncmF0aW9uXG4gIGp3dFNlY3JldDogc3RyaW5nO1xuICBkb21haW5OYW1lPzogc3RyaW5nO1xuICBjZXJ0aWZpY2F0ZUFybj86IHN0cmluZztcbiAgLy8gRHluYW1vREIgY29uZmlndXJhdGlvblxuICBlbmFibGVEeW5hbW9EQj86IGJvb2xlYW47XG4gIGZyZWVUaWVyT3B0aW1pemVkPzogYm9vbGVhbjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBCYWNrZW5kU3RhY2tQcm9wcyBleHRlbmRzIGNkay5TdGFja1Byb3BzIHtcbiAgY29uZmlnOiBTdGFja0NvbmZpZztcbn1cblxuZXhwb3J0IGNsYXNzIEJhY2tlbmRTdGFjayBleHRlbmRzIGNkay5TdGFjayB7XG4gIHB1YmxpYyByZWFkb25seSBhcGlVcmw6IHN0cmluZztcbiAgcHVibGljIHJlYWRvbmx5IGx5cmljc1MzQnVja2V0OiBzMy5CdWNrZXQ7XG4gIHB1YmxpYyByZWFkb25seSBsYW1iZGFGdW5jdGlvbjogbGFtYmRhLkZ1bmN0aW9uO1xuICBwdWJsaWMgcmVhZG9ubHkgZHluYW1vREJUYWJsZXM/OiBEeW5hbW9EQlRhYmxlcztcbiAgcHVibGljIHJlYWRvbmx5IGFsZXJ0VG9waWM6IHNucy5Ub3BpYztcbiAgcHVibGljIHJlYWRvbmx5IGNvc3RNb25pdG9yaW5nPzogQ29zdE1vbml0b3Jpbmc7XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IEJhY2tlbmRTdGFja1Byb3BzKSB7XG4gICAgc3VwZXIoc2NvcGUsIGlkLCBwcm9wcyk7XG5cbiAgICBjb25zdCB7IGNvbmZpZyB9ID0gcHJvcHM7XG4gICAgXG4gICAgLy8gU2ltcGxpZmllZCBkZXBsb3ltZW50IC0gc2tpcCB2YWxpZGF0aW9uIGZvciBub3dcblxuICAgIC8vIEdldCBmcm9udGVuZCBVUkwgZm9yIENPUlMgY29uZmlndXJhdGlvblxuICAgIGNvbnN0IGZyb250ZW5kVXJsID0gY29uZmlnLmVudmlyb25tZW50ID09PSAncHJvZCcgXG4gICAgICA/ICdodHRwczovL2QxeGZ4amFqaHhtNWdzLmNsb3VkZnJvbnQubmV0J1xuICAgICAgOiAnaHR0cDovL2xvY2FsaG9zdDozMDAwJztcblxuICAgIC8vIENyZWF0ZSBTTlMgdG9waWMgZm9yIGNvc3QgYWxlcnRzXG4gICAgdGhpcy5hbGVydFRvcGljID0gbmV3IHNucy5Ub3BpYyh0aGlzLCAnQ29zdEFsZXJ0VG9waWMnLCB7XG4gICAgICB0b3BpY05hbWU6IGBzcnVqYW5hLWNvc3QtYWxlcnRzLSR7Y29uZmlnLmVudmlyb25tZW50fS0ke0RhdGUubm93KCl9YCxcbiAgICAgIGRpc3BsYXlOYW1lOiAnU3J1amFuYU9ubGluZSBDb3N0IEFsZXJ0cydcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBEeW5hbW9EQiB0YWJsZXMgaWYgZW5hYmxlZFxuICAgIGlmIChjb25maWcuZW5hYmxlRHluYW1vREIpIHtcbiAgICAgIHRoaXMuZHluYW1vREJUYWJsZXMgPSBuZXcgRHluYW1vREJUYWJsZXModGhpcywgJ0R5bmFtb0RCVGFibGVzJywge1xuICAgICAgICBlbnZpcm9ubWVudDogY29uZmlnLmVudmlyb25tZW50LFxuICAgICAgICBmcmVlVGllck9wdGltaXplZDogY29uZmlnLmZyZWVUaWVyT3B0aW1pemVkID8/IHRydWUsXG4gICAgICAgIGFsZXJ0VG9waWM6IHRoaXMuYWxlcnRUb3BpY1xuICAgICAgfSk7XG5cbiAgICAgIC8vIENyZWF0ZSBjb21wcmVoZW5zaXZlIGNvc3QgbW9uaXRvcmluZ1xuICAgICAgdGhpcy5jb3N0TW9uaXRvcmluZyA9IG5ldyBDb3N0TW9uaXRvcmluZyh0aGlzLCAnQ29zdE1vbml0b3JpbmcnLCB7XG4gICAgICAgIGVudmlyb25tZW50OiBjb25maWcuZW52aXJvbm1lbnQsXG4gICAgICAgIGR5bmFtb0RCVGFibGVzOiB0aGlzLmR5bmFtb0RCVGFibGVzLFxuICAgICAgICBtb250aGx5QnVkZ2V0TGltaXQ6IDEwIC8vICQxMCBtb250aGx5IGJ1ZGdldFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgLy8gUzMgQnVja2V0IGZvciBseXJpY3Mgc3RvcmFnZSB3aXRoIHNpbXBsaWZpZWQgY29uZmlndXJhdGlvblxuICAgIHRoaXMubHlyaWNzUzNCdWNrZXQgPSBuZXcgczMuQnVja2V0KHRoaXMsICdMeXJpY3NTdG9yYWdlQnVja2V0Jywge1xuICAgICAgYnVja2V0TmFtZTogYHNydWphbmEtbHlyaWNzLSR7Y29uZmlnLmVudmlyb25tZW50fS0ke3RoaXMuYWNjb3VudH0tJHtEYXRlLm5vdygpfWAsXG4gICAgICBlbmNyeXB0aW9uOiBzMy5CdWNrZXRFbmNyeXB0aW9uLlMzX01BTkFHRUQsXG4gICAgICBibG9ja1B1YmxpY0FjY2VzczogczMuQmxvY2tQdWJsaWNBY2Nlc3MuQkxPQ0tfQUxMLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY29uZmlnLmVudmlyb25tZW50ID09PSAncHJvZCcgXG4gICAgICAgID8gY2RrLlJlbW92YWxQb2xpY3kuUkVUQUlOIFxuICAgICAgICA6IGNkay5SZW1vdmFsUG9saWN5LkRFU1RST1ksXG4gICAgICAvLyBTaW1wbGlmaWVkIENPUlMgY29uZmlndXJhdGlvblxuICAgICAgY29yczogW3tcbiAgICAgICAgYWxsb3dlZE1ldGhvZHM6IFtzMy5IdHRwTWV0aG9kcy5HRVQsIHMzLkh0dHBNZXRob2RzLlBVVCwgczMuSHR0cE1ldGhvZHMuUE9TVF0sXG4gICAgICAgIGFsbG93ZWRPcmlnaW5zOiBbZnJvbnRlbmRVcmxdLFxuICAgICAgICBhbGxvd2VkSGVhZGVyczogWycqJ11cbiAgICAgIH1dXG4gICAgfSk7XG5cbiAgICAvLyBQcmVwYXJlIGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgIGNvbnN0IGxhbWJkYUVudmlyb25tZW50OiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0ge1xuICAgICAgTk9ERV9FTlY6IGNvbmZpZy5lbnZpcm9ubWVudCxcbiAgICAgIEpXVF9TRUNSRVQ6IGNvbmZpZy5qd3RTZWNyZXQsXG4gICAgICBDT1JTX09SSUdJTjogZnJvbnRlbmRVcmwsXG4gICAgICBMWVJJQ1NfQlVDS0VUX05BTUU6IHRoaXMubHlyaWNzUzNCdWNrZXQuYnVja2V0TmFtZVxuICAgIH07XG5cbiAgICAvLyBBZGQgTW9uZ29EQiBVUkkgaWYgbm90IHVzaW5nIER5bmFtb0RCXG4gICAgaWYgKGNvbmZpZy5tb25nb2RiVXJpICYmICFjb25maWcuZW5hYmxlRHluYW1vREIpIHtcbiAgICAgIGxhbWJkYUVudmlyb25tZW50Lk1PTkdPREJfVVJJID0gY29uZmlnLm1vbmdvZGJVcmk7XG4gICAgfVxuXG4gICAgLy8gQWRkIER5bmFtb0RCIHRhYmxlIG5hbWVzIGlmIGVuYWJsZWRcbiAgICBpZiAodGhpcy5keW5hbW9EQlRhYmxlcykge1xuICAgICAgY29uc3QgdGFibGVOYW1lcyA9IHRoaXMuZHluYW1vREJUYWJsZXMuZ2V0VGFibGVOYW1lcygpO1xuICAgICAgbGFtYmRhRW52aXJvbm1lbnQuRFlOQU1PREJfU09OR1NfVEFCTEUgPSB0YWJsZU5hbWVzLnNvbmdzO1xuICAgICAgbGFtYmRhRW52aXJvbm1lbnQuRFlOQU1PREJfVVNFUlNfVEFCTEUgPSB0YWJsZU5hbWVzLnVzZXJzO1xuICAgICAgbGFtYmRhRW52aXJvbm1lbnQuRFlOQU1PREJfQ0FURUdPUklFU19UQUJMRSA9IHRhYmxlTmFtZXMuY2F0ZWdvcmllcztcbiAgICAgIC8vIE5vdGU6IEFXU19SRUdJT04gaXMgYXV0b21hdGljYWxseSBhdmFpbGFibGUgaW4gTGFtYmRhIHJ1bnRpbWUsIG5vIG5lZWQgdG8gc2V0IGl0XG4gICAgfVxuXG4gICAgLy8gTGFtYmRhIEFQSSBjb25zdHJ1Y3Qgd2l0aCBzaW1wbGlmaWVkIGNvbmZpZ3VyYXRpb25cbiAgICBjb25zdCBsYW1iZGFBcGkgPSBuZXcgTGFtYmRhQXBpKHRoaXMsICdTcnVqYW5hT25saW5lQXBpJywge1xuICAgICAgZnVuY3Rpb25OYW1lOiBgc3J1amFuYS1vbmxpbmUtYXBpLSR7Y29uZmlnLmVudmlyb25tZW50fS0ke0RhdGUubm93KCl9YCxcbiAgICAgIGVudmlyb25tZW50OiBsYW1iZGFFbnZpcm9ubWVudCxcbiAgICAgIGx5cmljc1MzQnVja2V0OiB0aGlzLmx5cmljc1MzQnVja2V0LFxuICAgICAgZHluYW1vREJUYWJsZXM6IHRoaXMuZHluYW1vREJUYWJsZXMsXG4gICAgICAvLyBTaW1wbGlmaWVkIExhbWJkYSBjb25maWd1cmF0aW9uXG4gICAgICBsYW1iZGFDb25maWc6IHtcbiAgICAgICAgbWVtb3J5U2l6ZTogMjU2LFxuICAgICAgICB0aW1lb3V0OiAzMFxuICAgICAgfSxcbiAgICAgIC8vIFNpbXBsaWZpZWQgQVBJIEdhdGV3YXkgY29uZmlndXJhdGlvblxuICAgICAgYXBpQ29uZmlnOiB7XG4gICAgICAgIHRocm90dGxpbmdCdXJzdExpbWl0OiAxMDAwLFxuICAgICAgICB0aHJvdHRsaW5nUmF0ZUxpbWl0OiA1MDAsXG4gICAgICAgIGxvZ2dpbmdFbmFibGVkOiB0cnVlXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBTdG9yZSByZWZlcmVuY2UgdG8gTGFtYmRhIGZ1bmN0aW9uXG4gICAgdGhpcy5sYW1iZGFGdW5jdGlvbiA9IGxhbWJkYUFwaS5sYW1iZGFGdW5jdGlvbjtcbiAgICB0aGlzLmFwaVVybCA9IGxhbWJkYUFwaS5hcGkudXJsO1xuXG4gICAgLy8gTGV0IEFXUyBMYW1iZGEgY3JlYXRlIGxvZyBncm91cHMgYXV0b21hdGljYWxseSB0byBhdm9pZCBjb25mbGljdHNcblxuICAgIC8vIFN0YWNrIE91dHB1dHNcbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQXBpVXJsJywge1xuICAgICAgdmFsdWU6IHRoaXMuYXBpVXJsLFxuICAgICAgZGVzY3JpcHRpb246ICdBUEkgR2F0ZXdheSBVUkwnLFxuICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LUFwaVVybGBcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdMeXJpY3NCdWNrZXROYW1lJywge1xuICAgICAgdmFsdWU6IHRoaXMubHlyaWNzUzNCdWNrZXQuYnVja2V0TmFtZSxcbiAgICAgIGRlc2NyaXB0aW9uOiAnUzMgQnVja2V0IGZvciBseXJpY3Mgc3RvcmFnZScsXG4gICAgICBleHBvcnROYW1lOiBgJHtpZH0tTHlyaWNzQnVja2V0TmFtZWBcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdMYW1iZGFGdW5jdGlvbk5hbWUnLCB7XG4gICAgICB2YWx1ZTogdGhpcy5sYW1iZGFGdW5jdGlvbi5mdW5jdGlvbk5hbWUsXG4gICAgICBkZXNjcmlwdGlvbjogJ0xhbWJkYSBmdW5jdGlvbiBuYW1lJyxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2lkfS1MYW1iZGFGdW5jdGlvbk5hbWVgXG4gICAgfSk7XG5cbiAgICAvLyBEeW5hbW9EQiBvdXRwdXRzIGlmIGVuYWJsZWRcbiAgICBpZiAodGhpcy5keW5hbW9EQlRhYmxlcykge1xuICAgICAgY29uc3QgdGFibGVOYW1lcyA9IHRoaXMuZHluYW1vREJUYWJsZXMuZ2V0VGFibGVOYW1lcygpO1xuICAgICAgXG4gICAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRHluYW1vREJTb25nc1RhYmxlJywge1xuICAgICAgICB2YWx1ZTogdGFibGVOYW1lcy5zb25ncyxcbiAgICAgICAgZGVzY3JpcHRpb246ICdEeW5hbW9EQiBTb25ncyB0YWJsZSBuYW1lJyxcbiAgICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LUR5bmFtb0RCU29uZ3NUYWJsZWBcbiAgICAgIH0pO1xuXG4gICAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRHluYW1vREJVc2Vyc1RhYmxlJywge1xuICAgICAgICB2YWx1ZTogdGFibGVOYW1lcy51c2VycyxcbiAgICAgICAgZGVzY3JpcHRpb246ICdEeW5hbW9EQiBVc2VycyB0YWJsZSBuYW1lJyxcbiAgICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LUR5bmFtb0RCVXNlcnNUYWJsZWBcbiAgICAgIH0pO1xuXG4gICAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnRHluYW1vREJDYXRlZ29yaWVzVGFibGUnLCB7XG4gICAgICAgIHZhbHVlOiB0YWJsZU5hbWVzLmNhdGVnb3JpZXMsXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnRHluYW1vREIgQ2F0ZWdvcmllcyB0YWJsZSBuYW1lJyxcbiAgICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LUR5bmFtb0RCQ2F0ZWdvcmllc1RhYmxlYFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0FsZXJ0VG9waWNBcm4nLCB7XG4gICAgICB2YWx1ZTogdGhpcy5hbGVydFRvcGljLnRvcGljQXJuLFxuICAgICAgZGVzY3JpcHRpb246ICdTTlMgdG9waWMgZm9yIGNvc3QgYWxlcnRzJyxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2lkfS1BbGVydFRvcGljQXJuYFxuICAgIH0pO1xuXG4gICAgLy8gQ29zdCBtb25pdG9yaW5nIG91dHB1dHMgaWYgZW5hYmxlZFxuICAgIGlmICh0aGlzLmNvc3RNb25pdG9yaW5nKSB7XG4gICAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQ29zdERhc2hib2FyZE5hbWUnLCB7XG4gICAgICAgIHZhbHVlOiB0aGlzLmNvc3RNb25pdG9yaW5nLmRhc2hib2FyZC5kYXNoYm9hcmROYW1lLFxuICAgICAgICBkZXNjcmlwdGlvbjogJ0Nsb3VkV2F0Y2ggZGFzaGJvYXJkIGZvciBjb3N0IG1vbml0b3JpbmcnLFxuICAgICAgICBleHBvcnROYW1lOiBgJHtpZH0tQ29zdERhc2hib2FyZE5hbWVgXG4gICAgICB9KTtcblxuICAgICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0J1ZGdldE5hbWUnLCB7XG4gICAgICAgIHZhbHVlOiB0aGlzLmNvc3RNb25pdG9yaW5nLmJ1ZGdldC5yZWYsXG4gICAgICAgIGRlc2NyaXB0aW9uOiAnQVdTIEJ1ZGdldCBmb3IgbW9udGhseSBjb3N0IHRyYWNraW5nJyxcbiAgICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LUJ1ZGdldE5hbWVgXG4gICAgICB9KTtcbiAgICB9XG4gIH1cbn0iXX0=