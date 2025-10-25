import * as cdk from 'aws-cdk-lib';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as snsSubscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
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
    storageGB?: number; // Default: 20GB (80% of 25GB)
    readCapacityUnits?: number; // Default: 20 RCU (80% of 25)
    writeCapacityUnits?: number; // Default: 20 WCU (80% of 25)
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
export class CostMonitoring extends Construct {
  /** SNS topic for cost alerts */
  public readonly alertTopic: sns.Topic;

  /** CloudWatch dashboard for cost monitoring */
  public readonly dashboard: cloudwatch.Dashboard;

  /** Budget for monthly cost tracking */
  public readonly budget: budgets.CfnBudget;

  /** CloudWatch alarms */
  public readonly alarms: cloudwatch.Alarm[];

  constructor(scope: Construct, id: string, props: CostMonitoringProps) {
    super(scope, id);

    const monthlyBudgetLimit = props.monthlyBudgetLimit ?? 5;
    const thresholds = {
      storageGB: props.freeTierThresholds?.storageGB ?? 20,
      readCapacityUnits: props.freeTierThresholds?.readCapacityUnits ?? 20,
      writeCapacityUnits: props.freeTierThresholds?.writeCapacityUnits ?? 20
    };

    // Create SNS topic for alerts
    this.alertTopic = new sns.Topic(this, 'CostAlertTopic', {
      topicName: `srujana-cost-alerts-${props.environment}`,
      displayName: 'SrujanaOnline Cost Monitoring Alerts'
    });

    // Add email subscription if provided
    if (props.alertEmail) {
      this.alertTopic.addSubscription(
        new snsSubscriptions.EmailSubscription(props.alertEmail)
      );
    }

    // Create CloudWatch alarms for free tier monitoring
    this.alarms = this.createFreeTierAlarms(props.dynamoDBTables, thresholds);

    // Create budget for cost tracking
    this.budget = this.createBudget(monthlyBudgetLimit, props.environment);

    // Create cost monitoring dashboard
    this.dashboard = this.createCostDashboard(props.dynamoDBTables, props.environment);

    // Add tags
    cdk.Tags.of(this).add('Component', 'CostMonitoring');
    cdk.Tags.of(this).add('Environment', props.environment);
  }

  /**
   * Creates CloudWatch alarms for free tier usage monitoring
   */
  private createFreeTierAlarms(
    tables: DynamoDBTables, 
    thresholds: { storageGB: number; readCapacityUnits: number; writeCapacityUnits: number }
  ): cloudwatch.Alarm[] {
    const alarms: cloudwatch.Alarm[] = [];

    // Storage alarm for all tables combined
    const storageAlarm = new cloudwatch.Alarm(this, 'FreeTierStorageAlarm', {
      metric: new cloudwatch.MathExpression({
        expression: 'SUM([songsStorage, usersStorage, categoriesStorage]) / 1024 / 1024 / 1024', // Convert to GB
        usingMetrics: {
          songsStorage: new cloudwatch.Metric({
            namespace: 'AWS/DynamoDB',
            metricName: 'TableSizeBytes',
            dimensionsMap: { TableName: tables.songsTable.tableName },
            period: cdk.Duration.hours(6)
          }),
          usersStorage: new cloudwatch.Metric({
            namespace: 'AWS/DynamoDB',
            metricName: 'TableSizeBytes',
            dimensionsMap: { TableName: tables.usersTable.tableName },
            period: cdk.Duration.hours(6)
          }),
          categoriesStorage: new cloudwatch.Metric({
            namespace: 'AWS/DynamoDB',
            metricName: 'TableSizeBytes',
            dimensionsMap: { TableName: tables.categoriesTable.tableName },
            period: cdk.Duration.hours(6)
          })
        },
        period: cdk.Duration.hours(6)
      }),
      threshold: thresholds.storageGB,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: `DynamoDB storage usage approaching free tier limit (${thresholds.storageGB}GB of 25GB)`
    });

    // Read capacity alarm (sum across all tables and GSIs)
    const readCapacityAlarm = new cloudwatch.Alarm(this, 'FreeTierReadCapacityAlarm', {
      metric: new cloudwatch.MathExpression({
        expression: 'SUM([songsRead, usersRead, categoriesRead])',
        usingMetrics: {
          songsRead: tables.songsTable.metricConsumedReadCapacityUnits({
            period: cdk.Duration.minutes(5),
            statistic: 'Sum'
          }),
          usersRead: tables.usersTable.metricConsumedReadCapacityUnits({
            period: cdk.Duration.minutes(5),
            statistic: 'Sum'
          }),
          categoriesRead: tables.categoriesTable.metricConsumedReadCapacityUnits({
            period: cdk.Duration.minutes(5),
            statistic: 'Sum'
          })
        },
        period: cdk.Duration.minutes(5)
      }),
      threshold: thresholds.readCapacityUnits,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: `DynamoDB read capacity approaching free tier limit (${thresholds.readCapacityUnits} of 25 RCU)`
    });

    // Write capacity alarm (sum across all tables and GSIs)
    const writeCapacityAlarm = new cloudwatch.Alarm(this, 'FreeTierWriteCapacityAlarm', {
      metric: new cloudwatch.MathExpression({
        expression: 'SUM([songsWrite, usersWrite, categoriesWrite])',
        usingMetrics: {
          songsWrite: tables.songsTable.metricConsumedWriteCapacityUnits({
            period: cdk.Duration.minutes(5),
            statistic: 'Sum'
          }),
          usersWrite: tables.usersTable.metricConsumedWriteCapacityUnits({
            period: cdk.Duration.minutes(5),
            statistic: 'Sum'
          }),
          categoriesWrite: tables.categoriesTable.metricConsumedWriteCapacityUnits({
            period: cdk.Duration.minutes(5),
            statistic: 'Sum'
          })
        },
        period: cdk.Duration.minutes(5)
      }),
      threshold: thresholds.writeCapacityUnits,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: `DynamoDB write capacity approaching free tier limit (${thresholds.writeCapacityUnits} of 25 WCU)`
    });

    // Simplified throttling alarm - just monitor main table to avoid metric ID conflicts
    const throttlingAlarm = new cloudwatch.Alarm(this, 'DynamoDBThrottlingAlarm', {
      metric: tables.songsTable.metricThrottledRequestsForOperation('PutItem', {
        period: cdk.Duration.minutes(5),
        statistic: 'Sum'
      }),
      threshold: 5, // Alert on any throttling
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: 'DynamoDB requests are being throttled - may need capacity adjustment'
    });

    alarms.push(storageAlarm, readCapacityAlarm, writeCapacityAlarm, throttlingAlarm);

    // Add SNS actions to all alarms
    alarms.forEach(alarm => {
      alarm.addAlarmAction(new cloudwatchActions.SnsAction(this.alertTopic));
    });

    return alarms;
  }

  /**
   * Creates a budget for monthly cost tracking
   */
  private createBudget(monthlyLimit: number, environment: string): budgets.CfnBudget {
    return new budgets.CfnBudget(this, 'MonthlyBudget', {
      budget: {
        budgetName: `SrujanaOnline-${environment}-Monthly-Budget`,
        budgetLimit: {
          amount: monthlyLimit,
          unit: 'USD'
        },
        timeUnit: 'MONTHLY',
        budgetType: 'COST',
        costFilters: {
          Service: ['Amazon DynamoDB', 'AWS Lambda', 'Amazon S3', 'Amazon API Gateway']
        }
      },
      notificationsWithSubscribers: [
        {
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 80, // Alert at 80% of budget
            thresholdType: 'PERCENTAGE'
          },
          subscribers: [
            {
              subscriptionType: 'SNS',
              address: this.alertTopic.topicArn
            }
          ]
        },
        {
          notification: {
            notificationType: 'FORECASTED',
            comparisonOperator: 'GREATER_THAN',
            threshold: 100, // Alert when forecasted to exceed budget
            thresholdType: 'PERCENTAGE'
          },
          subscribers: [
            {
              subscriptionType: 'SNS',
              address: this.alertTopic.topicArn
            }
          ]
        }
      ]
    });
  }

  /**
   * Creates a comprehensive cost monitoring dashboard
   */
  private createCostDashboard(tables: DynamoDBTables, environment: string): cloudwatch.Dashboard {
    const dashboard = new cloudwatch.Dashboard(this, 'CostMonitoringDashboard', {
      dashboardName: `SrujanaOnline-${environment}-Cost-Monitoring`,
      defaultInterval: cdk.Duration.hours(1)
    });

    // Free tier usage widgets
    dashboard.addWidgets(
      // Storage usage
      new cloudwatch.GraphWidget({
        title: 'DynamoDB Storage Usage (Free Tier: 25GB)',
        left: [
          new cloudwatch.MathExpression({
            expression: 'SUM([songsStorage, usersStorage, categoriesStorage]) / 1024 / 1024 / 1024',
            usingMetrics: {
              songsStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.songsTable.tableName }
              }),
              usersStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.usersTable.tableName }
              }),
              categoriesStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.categoriesTable.tableName }
              })
            },
            label: 'Total Storage (GB)'
          })
        ],
        width: 12,
        height: 6
      }),

      // Read capacity usage
      new cloudwatch.GraphWidget({
        title: 'DynamoDB Read Capacity Usage (Free Tier: 25 RCU)',
        left: [
          tables.songsTable.metricConsumedReadCapacityUnits({ label: 'Songs Table' }),
          tables.usersTable.metricConsumedReadCapacityUnits({ label: 'Users Table' }),
          tables.categoriesTable.metricConsumedReadCapacityUnits({ label: 'Categories Table' })
        ],
        width: 12,
        height: 6
      }),

      // Write capacity usage
      new cloudwatch.GraphWidget({
        title: 'DynamoDB Write Capacity Usage (Free Tier: 25 WCU)',
        left: [
          tables.songsTable.metricConsumedWriteCapacityUnits({ label: 'Songs Table' }),
          tables.usersTable.metricConsumedWriteCapacityUnits({ label: 'Users Table' }),
          tables.categoriesTable.metricConsumedWriteCapacityUnits({ label: 'Categories Table' })
        ],
        width: 12,
        height: 6
      }),

      // Simplified throttling metrics - just monitor one operation to avoid ID conflicts
      new cloudwatch.GraphWidget({
        title: 'DynamoDB Throttled Requests (PutItem)',
        left: [
          tables.songsTable.metricThrottledRequestsForOperation('PutItem', { label: 'Songs Table' }),
          tables.usersTable.metricThrottledRequestsForOperation('PutItem', { label: 'Users Table' }),
          tables.categoriesTable.metricThrottledRequestsForOperation('PutItem', { label: 'Categories Table' })
        ],
        width: 12,
        height: 6
      })
    );

    // Add single value widgets for current usage
    dashboard.addWidgets(
      new cloudwatch.SingleValueWidget({
        title: 'Current Storage Usage',
        metrics: [
          new cloudwatch.MathExpression({
            expression: 'SUM([songsStorage, usersStorage, categoriesStorage]) / 1024 / 1024 / 1024',
            usingMetrics: {
              songsStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.songsTable.tableName }
              }),
              usersStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.usersTable.tableName }
              }),
              categoriesStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.categoriesTable.tableName }
              })
            }
          })
        ],
        width: 6,
        height: 3
      }),

      new cloudwatch.SingleValueWidget({
        title: 'Free Tier Remaining (GB)',
        metrics: [
          new cloudwatch.MathExpression({
            expression: '25 - (SUM([songsStorage, usersStorage, categoriesStorage]) / 1024 / 1024 / 1024)',
            usingMetrics: {
              songsStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.songsTable.tableName }
              }),
              usersStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.usersTable.tableName }
              }),
              categoriesStorage: new cloudwatch.Metric({
                namespace: 'AWS/DynamoDB',
                metricName: 'TableSizeBytes',
                dimensionsMap: { TableName: tables.categoriesTable.tableName }
              })
            }
          })
        ],
        width: 6,
        height: 3
      })
    );

    return dashboard;
  }

  /**
   * Adds a custom metric for tracking application-specific costs
   */
  public addCustomMetric(metricName: string, value: number, unit: cloudwatch.Unit = cloudwatch.Unit.COUNT): void {
    const metric = new cloudwatch.Metric({
      namespace: 'SrujanaOnline/Cost',
      metricName,
      unit
    });

    // You can publish this metric from your application code
    // using AWS SDK CloudWatch.putMetricData()
  }

  /**
   * Gets the alert topic ARN for external integrations
   */
  public getAlertTopicArn(): string {
    return this.alertTopic.topicArn;
  }
}