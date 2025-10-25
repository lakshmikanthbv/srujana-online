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
exports.DynamoDBTables = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const cloudwatch = __importStar(require("aws-cdk-lib/aws-cloudwatch"));
const cloudwatchActions = __importStar(require("aws-cdk-lib/aws-cloudwatch-actions"));
const dynamodb = __importStar(require("aws-cdk-lib/aws-dynamodb"));
const constructs_1 = require("constructs");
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
class DynamoDBTables extends constructs_1.Construct {
    /** The main songs table */
    songsTable;
    /** The users table */
    usersTable;
    /** The categories table */
    categoriesTable;
    /** CloudWatch alarms for monitoring */
    alarms;
    constructor(scope, id, props) {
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
    createSongsTable(tablePrefix, environment, freeTierOptimized, pointInTimeRecovery) {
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
    createUsersTable(tablePrefix, environment, freeTierOptimized, pointInTimeRecovery) {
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
    createCategoriesTable(tablePrefix, environment, freeTierOptimized, pointInTimeRecovery) {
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
    addAutoScaling(table, resourceName, isGSI = false) {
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
        }
        else {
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
    createMonitoringAlarms(alertTopic) {
        const alarms = [];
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
    getTableNames() {
        return {
            songs: this.songsTable.tableName,
            users: this.usersTable.tableName,
            categories: this.categoriesTable.tableName
        };
    }
    /**
     * Gets all table ARNs for IAM permissions
     */
    getTableArns() {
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
    createCostDashboard() {
        const dashboard = new cloudwatch.Dashboard(this, 'DynamoDBCostDashboard', {
            dashboardName: `DynamoDB-Cost-Monitoring-${this.node.id}`,
            defaultInterval: cdk.Duration.hours(1)
        });
        // Add widgets for monitoring
        dashboard.addWidgets(new cloudwatch.GraphWidget({
            title: 'Read Capacity Units Consumed',
            left: [
                this.songsTable.metricConsumedReadCapacityUnits(),
                this.usersTable.metricConsumedReadCapacityUnits(),
                this.categoriesTable.metricConsumedReadCapacityUnits()
            ],
            width: 12,
            height: 6
        }), new cloudwatch.GraphWidget({
            title: 'Write Capacity Units Consumed',
            left: [
                this.songsTable.metricConsumedWriteCapacityUnits(),
                this.usersTable.metricConsumedWriteCapacityUnits(),
                this.categoriesTable.metricConsumedWriteCapacityUnits()
            ],
            width: 12,
            height: 6
        }));
        return dashboard;
    }
}
exports.DynamoDBTables = DynamoDBTables;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZHluYW1vZGItdGFibGVzLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiZHluYW1vZGItdGFibGVzLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUEsaURBQW1DO0FBQ25DLHVFQUF5RDtBQUN6RCxzRkFBd0U7QUFDeEUsbUVBQXFEO0FBRXJELDJDQUF1QztBQWlDdkM7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQXFCRztBQUNILE1BQWEsY0FBZSxTQUFRLHNCQUFTO0lBQzNDLDJCQUEyQjtJQUNYLFVBQVUsQ0FBaUI7SUFFM0Msc0JBQXNCO0lBQ04sVUFBVSxDQUFpQjtJQUUzQywyQkFBMkI7SUFDWCxlQUFlLENBQWlCO0lBRWhELHVDQUF1QztJQUN2QixNQUFNLENBQXFCO0lBRTNDLFlBQVksS0FBZ0IsRUFBRSxFQUFVLEVBQUUsS0FBMEI7UUFDbEUsS0FBSyxDQUFDLEtBQUssRUFBRSxFQUFFLENBQUMsQ0FBQztRQUVqQixNQUFNLFdBQVcsR0FBRyxLQUFLLENBQUMsV0FBVyxJQUFJLGVBQWUsQ0FBQztRQUN6RCxNQUFNLGlCQUFpQixHQUFHLEtBQUssQ0FBQyxpQkFBaUIsSUFBSSxJQUFJLENBQUM7UUFDMUQsTUFBTSxtQkFBbUIsR0FBRyxLQUFLLENBQUMsbUJBQW1CLElBQUksS0FBSyxDQUFDO1FBRS9ELCtCQUErQjtRQUMvQixJQUFJLENBQUMsVUFBVSxHQUFHLElBQUksQ0FBQyxnQkFBZ0IsQ0FBQyxXQUFXLEVBQUUsS0FBSyxDQUFDLFdBQVcsRUFBRSxpQkFBaUIsRUFBRSxtQkFBbUIsQ0FBQyxDQUFDO1FBRWhILDhCQUE4QjtRQUM5QixJQUFJLENBQUMsVUFBVSxHQUFHLElBQUksQ0FBQyxnQkFBZ0IsQ0FBQyxXQUFXLEVBQUUsS0FBSyxDQUFDLFdBQVcsRUFBRSxpQkFBaUIsRUFBRSxtQkFBbUIsQ0FBQyxDQUFDO1FBRWhILDBCQUEwQjtRQUMxQixJQUFJLENBQUMsZUFBZSxHQUFHLElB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QUMsK0JBQStCLEVBQUU7Z0JBQ2pELElBQUksQ0FBQyxlQUFlLENBQUMsK0JBQStCLEVBQUU7YUFDdkQ7WUFDRCxLQUFLLEVBQUUsRUFBRTtZQUNULE1BQU0sRUFBRSxDQUFDO1NBQ1YsQ0FBQyxFQUNGLElBQUksVUFBVSxDQUFDLFdBQVcsQ0FBQztZQUN6QixLQUFLLEVBQUUsK0JBQStCO1lBQ3RDLElBQUksRUFBRTtnQkFDSixJQUFJLENBQUMsVUFBVSxDQUFDLGdDQUFnQyxFQUFFO2dCQUNsRCxJQUFJLENBQUMsVUFBVSxDQUFDLGdDQUFnQyxFQUFFO2dCQUNsRCxJQUFJLENBQUMsZUFBZSxDQUFDLGdDQUFnQyxFQUFFO2FBQ3hEO1lBQ0QsS0FBSyxFQUFFLEVBQUU7WUFDVCxNQUFNLEVBQUUsQ0FBQztTQUNWLENBQUMsQ0FDSCxDQUFDO1FBRUYsT0FBTyxTQUFTLENBQUM7SUFDbkIsQ0FBQztDQUNGO0FBeFlELHdDQXdZQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XG5pbXBvcnQgKiBhcyBjbG91ZHdhdGNoIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZHdhdGNoJztcbmltcG9ydCAqIGFzIGNsb3Vkd2F0Y2hBY3Rpb25zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZHdhdGNoLWFjdGlvbnMnO1xuaW1wb3J0ICogYXMgZHluYW1vZGIgZnJvbSAnYXdzLWNkay1saWIvYXdzLWR5bmFtb2RiJztcbmltcG9ydCAqIGFzIHNucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuXG4vKipcbiAqIENvbmZpZ3VyYXRpb24gcHJvcGVydGllcyBmb3IgdGhlIER5bmFtb0RCIHRhYmxlcyBjb25zdHJ1Y3RcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBEeW5hbW9EQlRhYmxlc1Byb3BzIHtcbiAgLyoqXG4gICAqIEVudmlyb25tZW50IG5hbWUgKGRldiwgc3RhZ2luZywgcHJvZClcbiAgICovXG4gIHJlYWRvbmx5IGVudmlyb25tZW50OiAnZGV2JyB8ICdzdGFnaW5nJyB8ICdwcm9kJztcblxuICAvKipcbiAgICogT3B0aW9uYWwgdGFibGUgbmFtZSBwcmVmaXhcbiAgICovXG4gIHJlYWRvbmx5IHRhYmxlUHJlZml4Pzogc3RyaW5nO1xuXG4gIC8qKlxuICAgKiBFbmFibGUgZnJlZSB0aWVyIG9wdGltaXphdGlvbiAoZGVmYXVsdDogdHJ1ZSlcbiAgICogV2hlbiBlbmFibGVkLCB1c2VzIHByb3Zpc2lvbmVkIGJpbGxpbmcgd2l0aCBmcmVlIHRpZXIgbGltaXRzXG4gICAqL1xuICByZWFkb25seSBmcmVlVGllck9wdGltaXplZD86IGJvb2xlYW47XG5cbiAgLyoqXG4gICAqIFNOUyB0b3BpYyBmb3IgY29zdCBhbGVydHMgKG9wdGlvbmFsKVxuICAgKi9cbiAgcmVhZG9ubHkgYWxlcnRUb3BpYz86IHNucy5Ub3BpYztcblxuICAvKipcbiAgICogRW5hYmxlIHBvaW50LWluLXRpbWUgcmVjb3ZlcnkgKGRlZmF1bHQ6IGZhbHNlIGZvciBjb3N0IG9wdGltaXphdGlvbilcbiAgICovXG4gIHJlYWRvbmx5IHBvaW50SW5UaW1lUmVjb3Zlcnk/OiBib29sZWFuO1xufVxuXG4vKipcbiAqIEEgY29uc3RydWN0IHRoYXQgY3JlYXRlcyBEeW5hbW9EQiB0YWJsZXMgb3B0aW1pemVkIGZvciB0aGUgU3J1amFuYU9ubGluZSBhcHBsaWNhdGlvblxuICogXG4gKiBUaGlzIGNvbnN0cnVjdCBjcmVhdGVzIHRoZSBmb2xsb3dpbmcgdGFibGVzOlxuICogLSBTb25ncyB0YWJsZSB3aXRoIEdTSXMgZm9yIGNhdGVnb3J5IGFuZCB1c2VyIHF1ZXJpZXNcbiAqIC0gVXNlcnMgdGFibGUgd2l0aCBHU0kgZm9yIGVtYWlsIGxvb2t1cFxuICogLSBDYXRlZ29yaWVzIHRhYmxlIGZvciBtZXRhZGF0YVxuICogXG4gKiBGZWF0dXJlczpcbiAqIC0gRnJlZSB0aWVyIG9wdGltaXplZCBjb25maWd1cmF0aW9uXG4gKiAtIEF1dG8tc2NhbGluZyB3aXRoaW4gZnJlZSB0aWVyIGxpbWl0c1xuICogLSBDbG91ZFdhdGNoIG1vbml0b3JpbmcgYW5kIGFsZXJ0aW5nXG4gKiAtIENvc3Qgb3B0aW1pemF0aW9uIHN0cmF0ZWdpZXNcbiAqIFxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IHRhYmxlcyA9IG5ldyBEeW5hbW9EQlRhYmxlcyh0aGlzLCAnVGFibGVzJywge1xuICogICBlbnZpcm9ubWVudDogJ3Byb2QnLFxuICogICBmcmVlVGllck9wdGltaXplZDogdHJ1ZVxuICogfSk7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGNsYXNzIER5bmFtb0RCVGFibGVzIGV4dGVuZHMgQ29uc3RydWN0IHtcbiAgLyoqIFRoZSBtYWluIHNvbmdzIHRhYmxlICovXG4gIHB1YmxpYyByZWFkb25seSBzb25nc1RhYmxlOiBkeW5hbW9kYi5UYWJsZTtcbiAgXG4gIC8qKiBUaGUgdXNlcnMgdGFibGUgKi9cbiAgcHVibGljIHJlYWRvbmx5IHVzZXJzVGFibGU6IGR5bmFtb2RiLlRhYmxlO1xuICBcbiAgLyoqIFRoZSBjYXRlZ29yaWVzIHRhYmxlICovXG4gIHB1YmxpYyByZWFkb25seSBjYXRlZ29yaWVzVGFibGU6IGR5bmFtb2RiLlRhYmxlO1xuXG4gIC8qKiBDbG91ZFdhdGNoIGFsYXJtcyBmb3IgbW9uaXRvcmluZyAqL1xuICBwdWJsaWMgcmVhZG9ubHkgYWxhcm1zOiBjbG91ZHdhdGNoLkFsYXJtW107XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IER5bmFtb0RCVGFibGVzUHJvcHMpIHtcbiAgICBzdXBlcihzY29wZSwgaWQpO1xuXG4gICAgY29uc3QgdGFibGVQcmVmaXggPSBwcm9wcy50YWJsZVByZWZpeCB8fCAnU3J1amFuYU9ubGluZSc7XG4gICAgY29uc3QgZnJlZVRpZXJPcHRpbWl6ZWQgPSBwcm9wcy5mcmVlVGllck9wdGltaXplZCA/PyB0cnVlO1xuICAgIGNvbnN0IHBvaW50SW5UaW1lUmVjb3ZlcnkgPSBwcm9wcy5wb2ludEluVGltZVJlY292ZXJ5ID8/IGZhbHNlO1xuXG4gICAgLy8gQ3JlYXRlIFNvbmdzIHRhYmxlIHdpdGggR1NJc1xuICAgIHRoaXMuc29uZ3NUYWJsZSA9IHRoaXMuY3JlYXRlU29uZ3NUYWJsZSh0YWJsZVByZWZpeCwgcHJvcHMuZW52aXJvbm1lbnQsIGZyZWVUaWVyT3B0aW1pemVkLCBwb2ludEluVGltZVJlY292ZXJ5KTtcbiAgICBcbiAgICAvLyBDcmVhdGUgVXNlcnMgdGFibGUgd2l0aCBHU0lcbiAgICB0aGlzLnVzZXJzVGFibGUgPSB0aGlzLmNyZWF0ZVVzZXJzVGFibGUodGFibGVQcmVmaXgsIHByb3BzLmVudmlyb25tZW50LCBmcmVlVGllck9wdGltaXplZCwgcG9pbnRJblRpbWVSZWNvdmVyeSk7XG4gICAgXG4gICAgLy8gQ3JlYXRlIENhdGVnb3JpZXMgdGFibGVcbiAgICB0aGlzLmNhdGVnb3JpZXNUYWJsZSA9IHRoaXMuY3JlYXRlQ2F0ZWdvcmllc1RhYmxlKHRhYmxlUHJlZml4LCBwcm9wcy5lbnZpcm9ubWVudCwgZnJlZVRpZXJPcHRpbWl6ZWQsIHBvaW50SW5UaW1lUmVjb3ZlcnkpO1xuXG4gICAgLy8gU2V0IHVwIG1vbml0b3JpbmcgYW5kIGFsZXJ0aW5nXG4gICAgdGhpcy5hbGFybXMgPSB0aGlzLmNyZWF0ZU1vbml0b3JpbmdBbGFybXMocHJvcHMuYWxlcnRUb3BpYyk7XG5cbiAgICAvLyBBZGQgdGFncyBmb3IgcmVzb3VyY2UgbWFuYWdlbWVudFxuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnQ29tcG9uZW50JywgJ0R5bmFtb0RCVGFibGVzJyk7XG4gICAgY2RrLlRhZ3Mub2YodGhpcykuYWRkKCdFbnZpcm9ubWVudCcsIHByb3BzLmVudmlyb25tZW50KTtcbiAgICBjZGsuVGFncy5vZih0aGlzKS5hZGQoJ0Nvc3RPcHRpbWl6ZWQnLCBmcmVlVGllck9wdGltaXplZC50b1N0cmluZygpKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHRoZSBTb25ncyB0YWJsZSB3aXRoIG9wdGltaXplZCBzY2hlbWEgYW5kIEdTSXNcbiAgICovXG4gIHByaXZhdGUgY3JlYXRlU29uZ3NUYWJsZShcbiAgICB0YWJsZVByZWZpeDogc3RyaW5nLCBcbiAgICBlbnZpcm9ubWVudDogc3RyaW5nLCBcbiAgICBmcmVlVGllck9wdGltaXplZDogYm9vbGVhbixcbiAgICBwb2ludEluVGltZVJlY292ZXJ5OiBib29sZWFuXG4gICk6IGR5bmFtb2RiLlRhYmxlIHtcbiAgICBjb25zdCB0YWJsZU5hbWUgPSBgJHt0YWJsZVByZWZpeH0tU29uZ3MtJHtlbnZpcm9ubWVudH1gO1xuICAgIFxuICAgIC8vIEZyZWUgdGllciBvcHRpbWl6ZWQgY29uZmlndXJhdGlvblxuICAgIGNvbnN0IGJpbGxpbmdNb2RlID0gZnJlZVRpZXJPcHRpbWl6ZWQgXG4gICAgICA/IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBST1ZJU0lPTkVEIFxuICAgICAgOiBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QQVlfUEVSX1JFUVVFU1Q7XG5cbiAgICBjb25zdCByZWFkQ2FwYWNpdHkgPSBmcmVlVGllck9wdGltaXplZCA/IDUgOiB1bmRlZmluZWQ7XG4gICAgY29uc3Qgd3JpdGVDYXBhY2l0eSA9IGZyZWVUaWVyT3B0aW1pemVkID8gNSA6IHVuZGVmaW5lZDtcblxuICAgIGNvbnN0IHRhYmxlID0gbmV3IGR5bmFtb2RiLlRhYmxlKHRoaXMsICdTb25nc1RhYmxlJywge1xuICAgICAgdGFibGVOYW1lLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdQSycsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HXG4gICAgICB9LFxuICAgICAgc29ydEtleToge1xuICAgICAgICBuYW1lOiAnU0snLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklOR1xuICAgICAgfSxcbiAgICAgIGJpbGxpbmdNb2RlLFxuICAgICAgcmVhZENhcGFjaXR5LFxuICAgICAgd3JpdGVDYXBhY2l0eSxcbiAgICAgIHBvaW50SW5UaW1lUmVjb3ZlcnksXG4gICAgICByZW1vdmFsUG9saWN5OiBlbnZpcm9ubWVudCA9PT0gJ3Byb2QnIFxuICAgICAgICA/IGNkay5SZW1vdmFsUG9saWN5LlJFVEFJTiBcbiAgICAgICAgOiBjZGsuUmVtb3ZhbFBvbGljeS5ERVNUUk9ZLFxuICAgICAgZW5jcnlwdGlvbjogZHluYW1vZGIuVGFibGVFbmNyeXB0aW9uLkFXU19NQU5BR0VELFxuICAgICAgLy8gRW5hYmxlIHN0cmVhbXMgZm9yIHBvdGVudGlhbCBmdXR1cmUgdXNlIChjaGFuZ2UgdHJhY2tpbmcpXG4gICAgICBzdHJlYW06IGR5bmFtb2RiLlN0cmVhbVZpZXdUeXBlLk5FV19BTkRfT0xEX0lNQUdFU1xuICAgIH0pO1xuXG4gICAgLy8gR1NJMTogQ2F0ZWdvcnktYmFzZWQgcXVlcmllcyAoY2F0ZWdvcnkgLT4gY3JlYXRlZEF0KVxuICAgIHRhYmxlLmFkZEdsb2JhbFNlY29uZGFyeUluZGV4KHtcbiAgICAgIGluZGV4TmFtZTogJ0dTSTEtQ2F0ZWdvcnlJbmRleCcsXG4gICAgICBwYXJ0aXRpb25LZXk6IHtcbiAgICAgICAgbmFtZTogJ0dTSTFQSycsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HXG4gICAgICB9LFxuICAgICAgc29ydEtleToge1xuICAgICAgICBuYW1lOiAnR1NJMVNLJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkdcbiAgICAgIH0sXG4gICAgICByZWFkQ2FwYWNpdHk6IGZyZWVUaWVyT3B0aW1pemVkID8gNSA6IHVuZGVmaW5lZCxcbiAgICAgIHdyaXRlQ2FwYWNpdHk6IGZyZWVUaWVyT3B0aW1pemVkID8gNSA6IHVuZGVmaW5lZCxcbiAgICAgIHByb2plY3Rpb25UeXBlOiBkeW5hbW9kYi5Qcm9qZWN0aW9uVHlwZS5BTExcbiAgICB9KTtcblxuICAgIC8vIEdTSTI6IFVzZXItYmFzZWQgcXVlcmllcyAodXBsb2FkZWRCeSAtPiBjcmVhdGVkQXQpXG4gICAgdGFibGUuYWRkR2xvYmFsU2Vjb25kYXJ5SW5kZXgoe1xuICAgICAgaW5kZXhOYW1lOiAnR1NJMi1Vc2VySW5kZXgnLFxuICAgICAgcGFydGl0aW9uS2V5OiB7XG4gICAgICAgIG5hbWU6ICdHU0kyUEsnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklOR1xuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ0dTSTJTSycsXG4gICAgICAgIHR5cGU6IGR5bmFtb2RiLkF0dHJpYnV0ZVR5cGUuU1RSSU5HXG4gICAgICB9LFxuICAgICAgcmVhZENhcGFjaXR5OiBmcmVlVGllck9wdGltaXplZCA/IDUgOiB1bmRlZmluZWQsXG4gICAgICB3cml0ZUNhcGFjaXR5OiBmcmVlVGllck9wdGltaXplZCA/IDUgOiB1bmRlZmluZWQsXG4gICAgICBwcm9qZWN0aW9uVHlwZTogZHluYW1vZGIuUHJvamVjdGlvblR5cGUuQUxMXG4gICAgfSk7XG5cbiAgICAvLyBOb3RlOiBBdXRvLXNjYWxpbmcgZGlzYWJsZWQgZm9yIHNpbXBsaWNpdHkgLSB1c2luZyBmaXhlZCBwcm92aXNpb25lZCBjYXBhY2l0eSB3aXRoaW4gZnJlZSB0aWVyXG5cbiAgICByZXR1cm4gdGFibGU7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyB0aGUgVXNlcnMgdGFibGUgd2l0aCBlbWFpbCBsb29rdXAgR1NJXG4gICAqL1xuICBwcml2YXRlIGNyZWF0ZVVzZXJzVGFibGUoXG4gICAgdGFibGVQcmVmaXg6IHN0cmluZywgXG4gICAgZW52aXJvbm1lbnQ6IHN0cmluZywgXG4gICAgZnJlZVRpZXJPcHRpbWl6ZWQ6IGJvb2xlYW4sXG4gICAgcG9pbnRJblRpbWVSZWNvdmVyeTogYm9vbGVhblxuICApOiBkeW5hbW9kYi5UYWJsZSB7XG4gICAgY29uc3QgdGFibGVOYW1lID0gYCR7dGFibGVQcmVmaXh9LVVzZXJzLSR7ZW52aXJvbm1lbnR9YDtcbiAgICBcbiAgICBjb25zdCBiaWxsaW5nTW9kZSA9IGZyZWVUaWVyT3B0aW1pemVkIFxuICAgICAgPyBkeW5hbW9kYi5CaWxsaW5nTW9kZS5QUk9WSVNJT05FRCBcbiAgICAgIDogZHluYW1vZGIuQmlsbGluZ01vZGUuUEFZX1BFUl9SRVFVRVNUO1xuXG4gICAgY29uc3QgcmVhZENhcGFjaXR5ID0gZnJlZVRpZXJPcHRpbWl6ZWQgPyAzIDogdW5kZWZpbmVkO1xuICAgIGNvbnN0IHdyaXRlQ2FwYWNpdHkgPSBmcmVlVGllck9wdGltaXplZCA/IDMgOiB1bmRlZmluZWQ7XG5cbiAgICBjb25zdCB0YWJsZSA9IG5ldyBkeW5hbW9kYi5UYWJsZSh0aGlzLCAnVXNlcnNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZSxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnUEsnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklOR1xuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ1NLJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkdcbiAgICAgIH0sXG4gICAgICBiaWxsaW5nTW9kZSxcbiAgICAgIHJlYWRDYXBhY2l0eSxcbiAgICAgIHdyaXRlQ2FwYWNpdHksXG4gICAgICBwb2ludEluVGltZVJlY292ZXJ5LFxuICAgICAgcmVtb3ZhbFBvbGljeTogZW52aXJvbm1lbnQgPT09ICdwcm9kJyBcbiAgICAgICAgPyBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4gXG4gICAgICAgIDogY2RrLlJlbW92YWxQb2xpY3kuREVTVFJPWSxcbiAgICAgIGVuY3J5cHRpb246IGR5bmFtb2RiLlRhYmxlRW5jcnlwdGlvbi5BV1NfTUFOQUdFRFxuICAgIH0pO1xuXG4gICAgLy8gR1NJMTogRW1haWwtYmFzZWQgbG9va3VwXG4gICAgdGFibGUuYWRkR2xvYmFsU2Vjb25kYXJ5SW5kZXgoe1xuICAgICAgaW5kZXhOYW1lOiAnR1NJMS1FbWFpbEluZGV4JyxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnR1NJMVBLJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkdcbiAgICAgIH0sXG4gICAgICBzb3J0S2V5OiB7XG4gICAgICAgIG5hbWU6ICdHU0kxU0snLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklOR1xuICAgICAgfSxcbiAgICAgIHJlYWRDYXBhY2l0eTogZnJlZVRpZXJPcHRpbWl6ZWQgPyAzIDogdW5kZWZpbmVkLFxuICAgICAgd3JpdGVDYXBhY2l0eTogZnJlZVRpZXJPcHRpbWl6ZWQgPyAzIDogdW5kZWZpbmVkLFxuICAgICAgcHJvamVjdGlvblR5cGU6IGR5bmFtb2RiLlByb2plY3Rpb25UeXBlLkFMTFxuICAgIH0pO1xuXG4gICAgLy8gTm90ZTogQXV0by1zY2FsaW5nIGRpc2FibGVkIGZvciBzaW1wbGljaXR5IC0gdXNpbmcgZml4ZWQgcHJvdmlzaW9uZWQgY2FwYWNpdHkgd2l0aGluIGZyZWUgdGllclxuXG4gICAgcmV0dXJuIHRhYmxlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgdGhlIENhdGVnb3JpZXMgdGFibGUgZm9yIG1ldGFkYXRhXG4gICAqL1xuICBwcml2YXRlIGNyZWF0ZUNhdGVnb3JpZXNUYWJsZShcbiAgICB0YWJsZVByZWZpeDogc3RyaW5nLCBcbiAgICBlbnZpcm9ubWVudDogc3RyaW5nLCBcbiAgICBmcmVlVGllck9wdGltaXplZDogYm9vbGVhbixcbiAgICBwb2ludEluVGltZVJlY292ZXJ5OiBib29sZWFuXG4gICk6IGR5bmFtb2RiLlRhYmxlIHtcbiAgICBjb25zdCB0YWJsZU5hbWUgPSBgJHt0YWJsZVByZWZpeH0tQ2F0ZWdvcmllcy0ke2Vudmlyb25tZW50fWA7XG4gICAgXG4gICAgY29uc3QgYmlsbGluZ01vZGUgPSBmcmVlVGllck9wdGltaXplZCBcbiAgICAgID8gZHluYW1vZGIuQmlsbGluZ01vZGUuUFJPVklTSU9ORUQgXG4gICAgICA6IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBBWV9QRVJfUkVRVUVTVDtcblxuICAgIGNvbnN0IHJlYWRDYXBhY2l0eSA9IGZyZWVUaWVyT3B0aW1pemVkID8gMiA6IHVuZGVmaW5lZDtcbiAgICBjb25zdCB3cml0ZUNhcGFjaXR5ID0gZnJlZVRpZXJPcHRpbWl6ZWQgPyAyIDogdW5kZWZpbmVkO1xuXG4gICAgY29uc3QgdGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ0NhdGVnb3JpZXNUYWJsZScsIHtcbiAgICAgIHRhYmxlTmFtZSxcbiAgICAgIHBhcnRpdGlvbktleToge1xuICAgICAgICBuYW1lOiAnUEsnLFxuICAgICAgICB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklOR1xuICAgICAgfSxcbiAgICAgIHNvcnRLZXk6IHtcbiAgICAgICAgbmFtZTogJ1NLJyxcbiAgICAgICAgdHlwZTogZHluYW1vZGIuQXR0cmlidXRlVHlwZS5TVFJJTkdcbiAgICAgIH0sXG4gICAgICBiaWxsaW5nTW9kZSxcbiAgICAgIHJlYWRDYXBhY2l0eSxcbiAgICAgIHdyaXRlQ2FwYWNpdHksXG4gICAgICBwb2ludEluVGltZVJlY292ZXJ5LFxuICAgICAgcmVtb3ZhbFBvbGljeTogZW52aXJvbm1lbnQgPT09ICdwcm9kJyBcbiAgICAgICAgPyBjZGsuUmVtb3ZhbFBvbGljeS5SRVRBSU4gXG4gICAgICAgIDogY2RrLlJlbW92YWxQb2xpY3kuREVTVFJPWSxcbiAgICAgIGVuY3J5cHRpb246IGR5bmFtb2RiLlRhYmxlRW5jcnlwdGlvbi5BV1NfTUFOQUdFRFxuICAgIH0pO1xuXG4gICAgLy8gTm90ZTogQXV0by1zY2FsaW5nIGRpc2FibGVkIGZvciBzaW1wbGljaXR5IC0gdXNpbmcgZml4ZWQgcHJvdmlzaW9uZWQgY2FwYWNpdHkgd2l0aGluIGZyZWUgdGllclxuXG4gICAgcmV0dXJuIHRhYmxlO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgYXV0by1zY2FsaW5nIGNvbmZpZ3VyYXRpb24gdG8gc3RheSB3aXRoaW4gZnJlZSB0aWVyIGxpbWl0c1xuICAgKi9cbiAgcHJpdmF0ZSBhZGRBdXRvU2NhbGluZyh0YWJsZTogZHluYW1vZGIuVGFibGUsIHJlc291cmNlTmFtZTogc3RyaW5nLCBpc0dTSTogYm9vbGVhbiA9IGZhbHNlKTogdm9pZCB7XG4gICAgaWYgKGlzR1NJKSB7XG4gICAgICAvLyBGb3IgR1NJLCB1c2UgdGhlIEdTSS1zcGVjaWZpYyBhdXRvLXNjYWxpbmcgbWV0aG9kc1xuICAgICAgY29uc3QgcmVhZFNjYWxpbmcgPSB0YWJsZS5hdXRvU2NhbGVHbG9iYWxTZWNvbmRhcnlJbmRleFJlYWRDYXBhY2l0eShyZXNvdXJjZU5hbWUsIHtcbiAgICAgICAgbWluQ2FwYWNpdHk6IDEsXG4gICAgICAgIG1heENhcGFjaXR5OiA4IC8vIEtlZXAgR1NJcyBsb3dlciB0byBzdGF5IHdpdGhpbiBmcmVlIHRpZXJcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCB3cml0ZVNjYWxpbmcgPSB0YWJsZS5hdXRvU2NhbGVHbG9iYWxTZWNvbmRhcnlJbmRleFdyaXRlQ2FwYWNpdHkocmVzb3VyY2VOYW1lLCB7XG4gICAgICAgIG1pbkNhcGFjaXR5OiAxLFxuICAgICAgICBtYXhDYXBhY2l0eTogOFxuICAgICAgfSk7XG5cbiAgICAgIC8vIFNjYWxlIGJhc2VkIG9uIHV0aWxpemF0aW9uXG4gICAgICByZWFkU2NhbGluZy5zY2FsZU9uVXRpbGl6YXRpb24oe1xuICAgICAgICB0YXJnZXRVdGlsaXphdGlvblBlcmNlbnQ6IDcwLFxuICAgICAgICBzY2FsZUluQ29vbGRvd246IGNkay5EdXJhdGlvbi5zZWNvbmRzKDYwKSxcbiAgICAgICAgc2NhbGVPdXRDb29sZG93bjogY2RrLkR1cmF0aW9uLnNlY29uZHMoNjApXG4gICAgICB9KTtcblxuICAgICAgd3JpdGVTY2FsaW5nLnNjYWxlT25VdGlsaXphdGlvbih7XG4gICAgICAgIHRhcmdldFV0aWxpemF0aW9uUGVyY2VudDogNzAsXG4gICAgICAgIHNjYWxlSW5Db29sZG93bjogY2RrLkR1cmF0aW9uLnNlY29uZHMoNjApLFxuICAgICAgICBzY2FsZU91dENvb2xkb3duOiBjZGsuRHVyYXRpb24uc2Vjb25kcyg2MClcbiAgICAgIH0pO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBGb3IgbWFpbiB0YWJsZVxuICAgICAgY29uc3QgcmVhZFNjYWxpbmcgPSB0YWJsZS5hdXRvU2NhbGVSZWFkQ2FwYWNpdHkoe1xuICAgICAgICBtaW5DYXBhY2l0eTogMSxcbiAgICAgICAgbWF4Q2FwYWNpdHk6IDEwXG4gICAgICB9KTtcblxuICAgICAgY29uc3Qgd3JpdGVTY2FsaW5nID0gdGFibGUuYXV0b1NjYWxlV3JpdGVDYXBhY2l0eSh7XG4gICAgICAgIG1pbkNhcGFjaXR5OiAxLFxuICAgICAgICBtYXhDYXBhY2l0eTogMTBcbiAgICAgIH0pO1xuXG4gICAgICAvLyBTY2FsZSBiYXNlZCBvbiB1dGlsaXphdGlvblxuICAgICAgcmVhZFNjYWxpbmcuc2NhbGVPblV0aWxpemF0aW9uKHtcbiAgICAgICAgdGFyZ2V0VXRpbGl6YXRpb25QZXJjZW50OiA3MCxcbiAgICAgICAgc2NhbGVJbkNvb2xkb3duOiBjZGsuRHVyYXRpb24uc2Vjb25kcyg2MCksXG4gICAgICAgIHNjYWxlT3V0Q29vbGRvd246IGNkay5EdXJhdGlvbi5zZWNvbmRzKDYwKVxuICAgICAgfSk7XG5cbiAgICAgIHdyaXRlU2NhbGluZy5zY2FsZU9uVXRpbGl6YXRpb24oe1xuICAgICAgICB0YXJnZXRVdGlsaXphdGlvblBlcmNlbnQ6IDcwLFxuICAgICAgICBzY2FsZUluQ29vbGRvd246IGNkay5EdXJhdGlvbi5zZWNvbmRzKDYwKSxcbiAgICAgICAgc2NhbGVPdXRDb29sZG93bjogY2RrLkR1cmF0aW9uLnNlY29uZHMoNjApXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBDbG91ZFdhdGNoIGFsYXJtcyBmb3IgbW9uaXRvcmluZyBmcmVlIHRpZXIgdXNhZ2VcbiAgICovXG4gIHByaXZhdGUgY3JlYXRlTW9uaXRvcmluZ0FsYXJtcyhhbGVydFRvcGljPzogc25zLlRvcGljKTogY2xvdWR3YXRjaC5BbGFybVtdIHtcbiAgICBjb25zdCBhbGFybXM6IGNsb3Vkd2F0Y2guQWxhcm1bXSA9IFtdO1xuXG4gICAgLy8gU29uZ3MgdGFibGUgcmVhZCBjYXBhY2l0eSBhbGFybVxuICAgIGNvbnN0IHNvbmdzUmVhZEFsYXJtID0gbmV3IGNsb3Vkd2F0Y2guQWxhcm0odGhpcywgJ1NvbmdzVGFibGVSZWFkQ2FwYWNpdHlBbGFybScsIHtcbiAgICAgIG1ldHJpYzogdGhpcy5zb25nc1RhYmxlLm1ldHJpY0NvbnN1bWVkUmVhZENhcGFjaXR5VW5pdHMoe1xuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICBzdGF0aXN0aWM6ICdTdW0nXG4gICAgICB9KSxcbiAgICAgIHRocmVzaG9sZDogMjAsIC8vIEFsZXJ0IGF0IDgwJSBvZiBmcmVlIHRpZXIgKDI1IFJDVSlcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnU29uZ3MgdGFibGUgYXBwcm9hY2hpbmcgZnJlZSB0aWVyIHJlYWQgY2FwYWNpdHkgbGltaXQnXG4gICAgfSk7XG5cbiAgICAvLyBTb25ncyB0YWJsZSB3cml0ZSBjYXBhY2l0eSBhbGFybVxuICAgIGNvbnN0IHNvbmdzV3JpdGVBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdTb25nc1RhYmxlV3JpdGVDYXBhY2l0eUFsYXJtJywge1xuICAgICAgbWV0cmljOiB0aGlzLnNvbmdzVGFibGUubWV0cmljQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMoe1xuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICBzdGF0aXN0aWM6ICdTdW0nXG4gICAgICB9KSxcbiAgICAgIHRocmVzaG9sZDogMjAsIC8vIEFsZXJ0IGF0IDgwJSBvZiBmcmVlIHRpZXIgKDI1IFdDVSlcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAyLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnU29uZ3MgdGFibGUgYXBwcm9hY2hpbmcgZnJlZSB0aWVyIHdyaXRlIGNhcGFjaXR5IGxpbWl0J1xuICAgIH0pO1xuXG4gICAgLy8gU3RvcmFnZSBzaXplIGFsYXJtICgyNUdCIGZyZWUgdGllciBsaW1pdClcbiAgICBjb25zdCBzdG9yYWdlQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnRHluYW1vREJTdG9yYWdlQWxhcm0nLCB7XG4gICAgICBtZXRyaWM6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgIG1ldHJpY05hbWU6ICdUYWJsZVNpemVCeXRlcycsXG4gICAgICAgIGRpbWVuc2lvbnNNYXA6IHtcbiAgICAgICAgICBUYWJsZU5hbWU6IHRoaXMuc29uZ3NUYWJsZS50YWJsZU5hbWVcbiAgICAgICAgfSxcbiAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24uaG91cnMoNiksXG4gICAgICAgIHN0YXRpc3RpYzogJ0F2ZXJhZ2UnXG4gICAgICB9KSxcbiAgICAgIHRocmVzaG9sZDogMjE0NzQ4MzY0ODAsIC8vIDIwR0IgKDgwJSBvZiAyNUdCIGZyZWUgdGllcilcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAxLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnRHluYW1vREIgc3RvcmFnZSBhcHByb2FjaGluZyBmcmVlIHRpZXIgbGltaXQgKDI1R0IpJ1xuICAgIH0pO1xuXG4gICAgYWxhcm1zLnB1c2goc29uZ3NSZWFkQWxhcm0sIHNvbmdzV3JpdGVBbGFybSwgc3RvcmFnZUFsYXJtKTtcblxuICAgIC8vIEFkZCBTTlMgbm90aWZpY2F0aW9ucyBpZiB0b3BpYyBwcm92aWRlZFxuICAgIGlmIChhbGVydFRvcGljKSB7XG4gICAgICBhbGFybXMuZm9yRWFjaChhbGFybSA9PiB7XG4gICAgICAgIGFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoQWN0aW9ucy5TbnNBY3Rpb24oYWxlcnRUb3BpYykpO1xuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIGFsYXJtcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCB0YWJsZSBuYW1lcyBmb3IgZWFzeSByZWZlcmVuY2VcbiAgICovXG4gIHB1YmxpYyBnZXRUYWJsZU5hbWVzKCk6IHsgW2tleTogc3RyaW5nXTogc3RyaW5nIH0ge1xuICAgIHJldHVybiB7XG4gICAgICBzb25nczogdGhpcy5zb25nc1RhYmxlLnRhYmxlTmFtZSxcbiAgICAgIHVzZXJzOiB0aGlzLnVzZXJzVGFibGUudGFibGVOYW1lLFxuICAgICAgY2F0ZWdvcmllczogdGhpcy5jYXRlZ29yaWVzVGFibGUudGFibGVOYW1lXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCB0YWJsZSBBUk5zIGZvciBJQU0gcGVybWlzc2lvbnNcbiAgICovXG4gIHB1YmxpYyBnZXRUYWJsZUFybnMoKTogc3RyaW5nW10ge1xuICAgIHJldHVybiBbXG4gICAgICB0aGlzLnNvbmdzVGFibGUudGFibGVBcm4sXG4gICAgICB0aGlzLnVzZXJzVGFibGUudGFibGVBcm4sXG4gICAgICB0aGlzLmNhdGVnb3JpZXNUYWJsZS50YWJsZUFybixcbiAgICAgIC8vIEluY2x1ZGUgR1NJIEFSTnNcbiAgICAgIGAke3RoaXMuc29uZ3NUYWJsZS50YWJsZUFybn0vaW5kZXgvKmAsXG4gICAgICBgJHt0aGlzLnVzZXJzVGFibGUudGFibGVBcm59L2luZGV4LypgXG4gICAgXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgY29zdCBtb25pdG9yaW5nIGRhc2hib2FyZFxuICAgKi9cbiAgcHVibGljIGNyZWF0ZUNvc3REYXNoYm9hcmQoKTogY2xvdWR3YXRjaC5EYXNoYm9hcmQge1xuICAgIGNvbnN0IGRhc2hib2FyZCA9IG5ldyBjbG91ZHdhdGNoLkRhc2hib2FyZCh0aGlzLCAnRHluYW1vREJDb3N0RGFzaGJvYXJkJywge1xuICAgICAgZGFzaGJvYXJkTmFtZTogYER5bmFtb0RCLUNvc3QtTW9uaXRvcmluZy0ke3RoaXMubm9kZS5pZH1gLFxuICAgICAgZGVmYXVsdEludGVydmFsOiBjZGsuRHVyYXRpb24uaG91cnMoMSlcbiAgICB9KTtcblxuICAgIC8vIEFkZCB3aWRnZXRzIGZvciBtb25pdG9yaW5nXG4gICAgZGFzaGJvYXJkLmFkZFdpZGdldHMoXG4gICAgICBuZXcgY2xvdWR3YXRjaC5HcmFwaFdpZGdldCh7XG4gICAgICAgIHRpdGxlOiAnUmVhZCBDYXBhY2l0eSBVbml0cyBDb25zdW1lZCcsXG4gICAgICAgIGxlZnQ6IFtcbiAgICAgICAgICB0aGlzLnNvbmdzVGFibGUubWV0cmljQ29uc3VtZWRSZWFkQ2FwYWNpdHlVbml0cygpLFxuICAgICAgICAgIHRoaXMudXNlcnNUYWJsZS5tZXRyaWNDb25zdW1lZFJlYWRDYXBhY2l0eVVuaXRzKCksXG4gICAgICAgICAgdGhpcy5jYXRlZ29yaWVzVGFibGUubWV0cmljQ29uc3VtZWRSZWFkQ2FwYWNpdHlVbml0cygpXG4gICAgICAgIF0sXG4gICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgaGVpZ2h0OiA2XG4gICAgICB9KSxcbiAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgdGl0bGU6ICdXcml0ZSBDYXBhY2l0eSBVbml0cyBDb25zdW1lZCcsXG4gICAgICAgIGxlZnQ6IFtcbiAgICAgICAgICB0aGlzLnNvbmdzVGFibGUubWV0cmljQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMoKSxcbiAgICAgICAgICB0aGlzLnVzZXJzVGFibGUubWV0cmljQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMoKSxcbiAgICAgICAgICB0aGlzLmNhdGVnb3JpZXNUYWJsZS5tZXRyaWNDb25zdW1lZFdyaXRlQ2FwYWNpdHlVbml0cygpXG4gICAgICAgIF0sXG4gICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgaGVpZ2h0OiA2XG4gICAgICB9KVxuICAgICk7XG5cbiAgICByZXR1cm4gZGFzaGJvYXJkO1xuICB9XG59Il19