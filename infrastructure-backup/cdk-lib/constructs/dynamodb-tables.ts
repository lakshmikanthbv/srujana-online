import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions';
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
export class DynamoDBTables extends Construct {
  /** The main songs table */
  public readonly songsTable: dynamodb.Table;
  
  /** The users table */
  public readonly usersTable: dynamodb.Table;
  
  /** The categories table */
  public readonly categoriesTable: dynamodb.Table;

  /** CloudWatch alarms for monitoring */
  public readonly alarms: cloudwatch.Alarm[];

  constructor(scope: Construct, id: string, props: DynamoDBTablesProps) {
    super(scope, id);

    const tablePrefix = props.tablePrefix || 'SrujanaOnline';
    const freeTierOptimized = props.freeTierOptimized ?? true;
    const pointInTimeRecovery = props.pointInTimeRecovery ?? false;

    // Create Songs table with GSIs
    this.songsTable = this.createSongsTable(tablePrefix, props.environment, freeTierOptimized, pointInTimeRecovery);
    
    // Create Users table with GSI
    this.usersTable = this.createUsersTable(tablePrefix, props.environment, freeTierOptimized, pointInTimeRecovery);
    
    // Create Categories table
    this.categoriesTable = this.createCategoriesTable(tablePrefix, props.environment, freeTierOptimized, pointInTimeRecovery);

    // Set up monitoring and alerting
    this.alarms = this.createMonitoringAlarms(props.alertTopic);

    // Add tags for resource management
    cdk.Tags.of(this).add('Component', 'DynamoDBTables');
    cdk.Tags.of(this).add('Environment', props.environment);
    cdk.Tags.of(this).add('CostOptimized', freeTierOptimized.toString());
  }

  /**
   * Creates the Songs table with optimized schema and GSIs
   */
  private createSongsTable(
    tablePrefix: string, 
    environment: string, 
    freeTierOptimized: boolean,
    pointInTimeRecovery: boolean
  ): dynamodb.Table {
    const tableName = `${tablePrefix}-Songs-${environment}`;
    
    // Free tier optimized configuration
    const billingMode = freeTierOptimized 
      ? dynamodb.BillingMode.PROVISIONED 
      : dynamodb.BillingMode.PAY_PER_REQUEST;

    const readCapacity = freeTierOptimized ? 5 : undefined;
    const writeCapacity = freeTierOptimized ? 5 : undefined;

    const table = new dynamodb.Table(this, 'SongsTable', {
      tableName,
      partitionKey: {
        name: 'PK',
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: 'SK',
        type: dynamodb.AttributeType.STRING
      },
      billingMode,
      readCapacity,
      writeCapacity,
      pointInTimeRecovery,
      removalPolicy: environment === 'prod' 
        ? cdk.RemovalPolicy.RETAIN 
        : cdk.RemovalPolicy.DESTROY,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      // Enable streams for potential future use (change tracking)
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES
    });

    // GSI1: Category-based queries (category -> createdAt)
    table.addGlobalSecondaryIndex({
      indexName: 'GSI1-CategoryIndex',
      partitionKey: {
        name: 'GSI1PK',
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: 'GSI1SK',
        type: dynamodb.AttributeType.STRING
      },
      readCapacity: freeTierOptimized ? 5 : undefined,
      writeCapacity: freeTierOptimized ? 5 : undefined,
      projectionType: dynamodb.ProjectionType.ALL
    });

    // GSI2: User-based queries (uploadedBy -> createdAt)
    table.addGlobalSecondaryIndex({
      indexName: 'GSI2-UserIndex',
      partitionKey: {
        name: 'GSI2PK',
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: 'GSI2SK',
        type: dynamodb.AttributeType.STRING
      },
      readCapacity: freeTierOptimized ? 5 : undefined,
      writeCapacity: freeTierOptimized ? 5 : undefined,
      projectionType: dynamodb.ProjectionType.ALL
    });

    // Note: Auto-scaling disabled for simplicity - using fixed provisioned capacity within free tier

    return table;
  }

  /**
   * Creates the Users table with email lookup GSI
   */
  private createUsersTable(
    tablePrefix: string, 
    environment: string, 
    freeTierOptimized: boolean,
    pointInTimeRecovery: boolean
  ): dynamodb.Table {
    const tableName = `${tablePrefix}-Users-${environment}`;
    
    const billingMode = freeTierOptimized 
      ? dynamodb.BillingMode.PROVISIONED 
      : dynamodb.BillingMode.PAY_PER_REQUEST;

    const readCapacity = freeTierOptimized ? 3 : undefined;
    const writeCapacity = freeTierOptimized ? 3 : undefined;

    const table = new dynamodb.Table(this, 'UsersTable', {
      tableName,
      partitionKey: {
        name: 'PK',
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: 'SK',
        type: dynamodb.AttributeType.STRING
      },
      billingMode,
      readCapacity,
      writeCapacity,
      pointInTimeRecovery,
      removalPolicy: environment === 'prod' 
        ? cdk.RemovalPolicy.RETAIN 
        : cdk.RemovalPolicy.DESTROY,
      encryption: dynamodb.TableEncryption.AWS_MANAGED
    });

    // GSI1: Email-based lookup
    table.addGlobalSecondaryIndex({
      indexName: 'GSI1-EmailIndex',
      partitionKey: {
        name: 'GSI1PK',
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: 'GSI1SK',
        type: dynamodb.AttributeType.STRING
      },
      readCapacity: freeTierOptimized ? 3 : undefined,
      writeCapacity: freeTierOptimized ? 3 : undefined,
      projectionType: dynamodb.ProjectionType.ALL
    });

    // Note: Auto-scaling disabled for simplicity - using fixed provisioned capacity within free tier

    return table;
  }

  /**
   * Creates the Categories table for metadata
   */
  private createCategoriesTable(
    tablePrefix: string, 
    environment: string, 
    freeTierOptimized: boolean,
    pointInTimeRecovery: boolean
  ): dynamodb.Table {
    const tableName = `${tablePrefix}-Categories-${environment}`;
    
    const billingMode = freeTierOptimized 
      ? dynamodb.BillingMode.PROVISIONED 
      : dynamodb.BillingMode.PAY_PER_REQUEST;

    const readCapacity = freeTierOptimized ? 2 : undefined;
    const writeCapacity = freeTierOptimized ? 2 : undefined;

    const table = new dynamodb.Table(this, 'CategoriesTable', {
      tableName,
      partitionKey: {
        name: 'PK',
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: 'SK',
        type: dynamodb.AttributeType.STRING
      },
      billingMode,
      readCapacity,
      writeCapacity,
      pointInTimeRecovery,
      removalPolicy: environment === 'prod' 
        ? cdk.RemovalPolicy.RETAIN 
        : cdk.RemovalPolicy.DESTROY,
      encryption: dynamodb.TableEncryption.AWS_MANAGED
    });

    // Note: Auto-scaling disabled for simplicity - using fixed provisioned capacity within free tier

    return table;
  }

  /**
   * Adds auto-scaling configuration to stay within free tier limits
   */
  private addAutoScaling(table: dynamodb.Table, resourceName: string, isGSI: boolean = false): void {
    if (isGSI) {
      // For GSI, use the GSI-specific auto-scaling methods
      const readScaling = table.autoScaleGlobalSecondaryIndexReadCapacity(resourceName, {
        minCapacity: 1,
        maxCapacity: 8 // Keep GSIs lower to stay within free tier
      });

      const writeScaling = table.autoScaleGlobalSecondaryIndexWriteCapacity(resourceName, {
        minCapacity: 1,
        maxCapacity: 8
      });

      // Scale based on utilization
      readScaling.scaleOnUtilization({
        targetUtilizationPercent: 70,
        scaleInCooldown: cdk.Duration.seconds(60),
        scaleOutCooldown: cdk.Duration.seconds(60)
      });

      writeScaling.scaleOnUtilization({
        targetUtilizationPercent: 70,
        scaleInCooldown: cdk.Duration.seconds(60),
        scaleOutCooldown: cdk.Duration.seconds(60)
      });
    } else {
      // For main table
      const readScaling = table.autoScaleReadCapacity({
        minCapacity: 1,
        maxCapacity: 10
      });

      const writeScaling = table.autoScaleWriteCapacity({
        minCapacity: 1,
        maxCapacity: 10
      });

      // Scale based on utilization
      readScaling.scaleOnUtilization({
        targetUtilizationPercent: 70,
        scaleInCooldown: cdk.Duration.seconds(60),
        scaleOutCooldown: cdk.Duration.seconds(60)
      });

      writeScaling.scaleOnUtilization({
        targetUtilizationPercent: 70,
        scaleInCooldown: cdk.Duration.seconds(60),
        scaleOutCooldown: cdk.Duration.seconds(60)
      });
    }
  }

  /**
   * Creates CloudWatch alarms for monitoring free tier usage
   */
  private createMonitoringAlarms(alertTopic?: sns.Topic): cloudwatch.Alarm[] {
    const alarms: cloudwatch.Alarm[] = [];

    // Songs table read capacity alarm
    const songsReadAlarm = new cloudwatch.Alarm(this, 'SongsTableReadCapacityAlarm', {
      metric: this.songsTable.metricConsumedReadCapacityUnits({
        period: cdk.Duration.minutes(5),
        statistic: 'Sum'
      }),
      threshold: 20, // Alert at 80% of free tier (25 RCU)
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: 'Songs table approaching free tier read capacity limit'
    });

    // Songs table write capacity alarm
    const songsWriteAlarm = new cloudwatch.Alarm(this, 'SongsTableWriteCapacityAlarm', {
      metric: this.songsTable.metricConsumedWriteCapacityUnits({
        period: cdk.Duration.minutes(5),
        statistic: 'Sum'
      }),
      threshold: 20, // Alert at 80% of free tier (25 WCU)
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: 'Songs table approaching free tier write capacity limit'
    });

    // Storage size alarm (25GB free tier limit)
    const storageAlarm = new cloudwatch.Alarm(this, 'DynamoDBStorageAlarm', {
      metric: new cloudwatch.Metric({
        namespace: 'AWS/DynamoDB',
        metricName: 'TableSizeBytes',
        dimensionsMap: {
          TableName: this.songsTable.tableName
        },
        period: cdk.Duration.hours(6),
        statistic: 'Average'
      }),
      threshold: 21474836480, // 20GB (80% of 25GB free tier)
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: 'DynamoDB storage approaching free tier limit (25GB)'
    });

    alarms.push(songsReadAlarm, songsWriteAlarm, storageAlarm);

    // Add SNS notifications if topic provided
    if (alertTopic) {
      alarms.forEach(alarm => {
        alarm.addAlarmAction(new cloudwatchActions.SnsAction(alertTopic));
      });
    }

    return alarms;
  }

  /**
   * Gets all table names for easy reference
   */
  public getTableNames(): { [key: string]: string } {
    return {
      songs: this.songsTable.tableName,
      users: this.usersTable.tableName,
      categories: this.categoriesTable.tableName
    };
  }

  /**
   * Gets all table ARNs for IAM permissions
   */
  public getTableArns(): string[] {
    return [
      this.songsTable.tableArn,
      this.usersTable.tableArn,
      this.categoriesTable.tableArn,
      // Include GSI ARNs
      `${this.songsTable.tableArn}/index/*`,
      `${this.usersTable.tableArn}/index/*`
    ];
  }

  /**
   * Creates a cost monitoring dashboard
   */
  public createCostDashboard(): cloudwatch.Dashboard {
    const dashboard = new cloudwatch.Dashboard(this, 'DynamoDBCostDashboard', {
      dashboardName: `DynamoDB-Cost-Monitoring-${this.node.id}`,
      defaultInterval: cdk.Duration.hours(1)
    });

    // Add widgets for monitoring
    dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'Read Capacity Units Consumed',
        left: [
          this.songsTable.metricConsumedReadCapacityUnits(),
          this.usersTable.metricConsumedReadCapacityUnits(),
          this.categoriesTable.metricConsumedReadCapacityUnits()
        ],
        width: 12,
        height: 6
      }),
      new cloudwatch.GraphWidget({
        title: 'Write Capacity Units Consumed',
        left: [
          this.songsTable.metricConsumedWriteCapacityUnits(),
          this.usersTable.metricConsumedWriteCapacityUnits(),
          this.categoriesTable.metricConsumedWriteCapacityUnits()
        ],
        width: 12,
        height: 6
      })
    );

    return dashboard;
  }
}