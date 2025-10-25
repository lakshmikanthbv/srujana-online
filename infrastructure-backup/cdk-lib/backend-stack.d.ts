import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';
import { CostMonitoring } from './constructs/cost-monitoring';
import { DynamoDBTables } from './constructs/dynamodb-tables';
export interface StackConfig {
    environment: 'dev' | 'staging' | 'prod';
    region: 'ap-south-1';
    mongodbUri?: string;
    jwtSecret: string;
    domainName?: string;
    certificateArn?: string;
    enableDynamoDB?: boolean;
    freeTierOptimized?: boolean;
}
export interface BackendStackProps extends cdk.StackProps {
    config: StackConfig;
}
export declare class BackendStack extends cdk.Stack {
    readonly apiUrl: string;
    readonly lyricsS3Bucket: s3.Bucket;
    readonly lambdaFunction: lambda.Function;
    readonly dynamoDBTables?: DynamoDBTables;
    readonly alertTopic: sns.Topic;
    readonly costMonitoring?: CostMonitoring;
    constructor(scope: Construct, id: string, props: BackendStackProps);
}
