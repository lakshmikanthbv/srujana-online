import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import { Construct } from 'constructs';
import { DynamoDBTables } from './dynamodb-tables';
/**
 * Configuration properties for cost monitoring
 */
export interface CostMonitoringProps {
    /**
     * Environment name
     */
    readonly environment: 'dev' | 'staging' | 'prod';
    /**
     * DynamoDB tables to monitor
     */
    readonly dynamoDBTables: DynamoDBTables;
    /**
     * Email address for cost alerts
     */
    readonly alertEmail?: string;
    /**
     * Monthly budget limit in USD (default: 5)
     */
    readonly monthlyBudgetLimit?: number;
    /**
     * Free tier thresholds for alerting
     */
    readonly freeTierThresholds?: {
        storageGB?: number;
        readCapacityUnits?: number;
        writeCapacityUnits?: number;
    };
}
/**
 * A construct that provides comprehensive cost monitoring and alerting for DynamoDB
 *
 * Features:
 * - Free tier usage monitoring
 * - Budget alerts
 * - Cost dashboard
 * - Email notifications
 * - CloudWatch alarms
 *
 * @example
 * ```typescript
 * const costMonitoring = new CostMonitoring(this, 'CostMonitoring', {
 *   environment: 'prod',
 *   dynamoDBTables: tables,
 *   alertEmail: 'admin@example.com',
 *   monthlyBudgetLimit: 10
 * });
 * ```
 */
export declare class CostMonitoring extends Construct {
    /** SNS topic for cost alerts */
    readonly alertTopic: sns.Topic;
    /** CloudWatch dashboard for cost monitoring */
    readonly dashboard: cloudwatch.Dashboard;
    /** Budget for monthly cost tracking */
    readonly budget: budgets.CfnBudget;
    /** CloudWatch alarms */
    readonly alarms: cloudwatch.Alarm[];
    constructor(scope: Construct, id: string, props: CostMonitoringProps);
    /**
     * Creates CloudWatch alarms for free tier usage monitoring
     */
    private createFreeTierAlarms;
    /**
     * Creates a budget for monthly cost tracking
     */
    private createBudget;
    /**
     * Creates a comprehensive cost monitoring dashboard
     */
    private createCostDashboard;
    /**
     * Adds a custom metric for tracking application-specific costs
     */
    addCustomMetric(metricName: string, value: number, unit?: cloudwatch.Unit): void;
    /**
     * Gets the alert topic ARN for external integrations
     */
    getAlertTopicArn(): string;
}
