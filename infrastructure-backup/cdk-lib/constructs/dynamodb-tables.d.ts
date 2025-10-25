import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';
/**
 * Configuration properties for the DynamoDB tables construct
 */
export interface DynamoDBTablesProps {
    /**
     * Environment name (dev, staging, prod)
     */
    readonly environment: 'dev' | 'staging' | 'prod';
    /**
     * Optional table name prefix
     */
    readonly tablePrefix?: string;
    /**
     * Enable free tier optimization (default: true)
     * When enabled, uses provisioned billing with free tier limits
     */
    readonly freeTierOptimized?: boolean;
    /**
     * SNS topic for cost alerts (optional)
     */
    readonly alertTopic?: sns.Topic;
    /**
     * Enable point-in-time recovery (default: false for cost optimization)
     */
    readonly pointInTimeRecovery?: boolean;
}
/**
 * A construct that creates DynamoDB tables optimized for the SrujanaOnline application
 *
 * This construct creates the following tables:
 * - Songs table with GSIs for category and user queries
 * - Users table with GSI for email lookup
 * - Categories table for metadata
 *
 * Features:
 * - Free tier optimized configuration
 * - Auto-scaling within free tier limits
 * - CloudWatch monitoring and alerting
 * - Cost optimization strategies
 *
 * @example
 * ```typescript
 * const tables = new DynamoDBTables(this, 'Tables', {
 *   environment: 'prod',
 *   freeTierOptimized: true
 * });
 * ```
 */
export declare class DynamoDBTables extends Construct {
    /** The main songs table */
    readonly songsTable: dynamodb.Table;
    /** The users table */
    readonly usersTable: dynamodb.Table;
    /** The categories table */
    readonly categoriesTable: dynamodb.Table;
    /** CloudWatch alarms for monitoring */
    readonly alarms: cloudwatch.Alarm[];
    constructor(scope: Construct, id: string, props: DynamoDBTablesProps);
    /**
     * Creates the Songs table with optimized schema and GSIs
     */
    private createSongsTable;
    /**
     * Creates the Users table with email lookup GSI
     */
    private createUsersTable;
    /**
     * Creates the Categories table for metadata
     */
    private createCategoriesTable;
    /**
     * Adds auto-scaling configuration to stay within free tier limits
     */
    private addAutoScaling;
    /**
     * Creates CloudWatch alarms for monitoring free tier usage
     */
    private createMonitoringAlarms;
    /**
     * Gets all table names for easy reference
     */
    getTableNames(): {
        [key: string]: string;
    };
    /**
     * Gets all table ARNs for IAM permissions
     */
    getTableArns(): string[];
    /**
     * Creates a cost monitoring dashboard
     */
    createCostDashboard(): cloudwatch.Dashboard;
}
