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
exports.CostMonitoring = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const budgets = __importStar(require("aws-cdk-lib/aws-budgets"));
const cloudwatch = __importStar(require("aws-cdk-lib/aws-cloudwatch"));
const cloudwatchActions = __importStar(require("aws-cdk-lib/aws-cloudwatch-actions"));
const sns = __importStar(require("aws-cdk-lib/aws-sns"));
const snsSubscriptions = __importStar(require("aws-cdk-lib/aws-sns-subscriptions"));
const constructs_1 = require("constructs");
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
class CostMonitoring extends constructs_1.Construct {
    /** SNS topic for cost alerts */
    alertTopic;
    /** CloudWatch dashboard for cost monitoring */
    dashboard;
    /** Budget for monthly cost tracking */
    budget;
    /** CloudWatch alarms */
    alarms;
    constructor(scope, id, props) {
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
            this.alertTopic.addSubscription(new snsSubscriptions.EmailSubscription(props.alertEmail));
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
    createFreeTierAlarms(tables, thresholds) {
        const alarms = [];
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
    createBudget(monthlyLimit, environment) {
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
    createCostDashboard(tables, environment) {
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
        }));
        // Add single value widgets for current usage
        dashboard.addWidgets(new cloudwatch.SingleValueWidget({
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
        }), new cloudwatch.SingleValueWidget({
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
        }));
        return dashboard;
    }
    /**
     * Adds a custom metric for tracking application-specific costs
     */
    addCustomMetric(metricName, value, unit = cloudwatch.Unit.COUNT) {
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
    getAlertTopicArn() {
        return this.alertTopic.topicArn;
    }
}
exports.CostMonitoring = CostMonitoring;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29zdC1tb25pdG9yaW5nLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiY29zdC1tb25pdG9yaW5nLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUEsaURBQW1DO0FBQ25DLGlFQUFtRDtBQUNuRCx1RUFBeUQ7QUFDekQsc0ZBQXdFO0FBQ3hFLHlEQUEyQztBQUMzQyxvRkFBc0U7QUFDdEUsMkNBQXVDO0FBcUN2Qzs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQW1CRztBQUNILE1BQWEsY0FBZSxTQUFRLHNCQUFTO0lBQzNDLGdDQUFnQztJQUNoQixVQUFVLENBQVk7SUFFdEMsK0NBQStDO0lBQy9CLFNBQVMsQ0FBdUI7SUFFaEQsdUNBQXVDO0lBQ3ZCLE1BQU0sQ0FBb0I7SUFFMUMsd0JBQXdCO0lBQ1IsTUFBTSxDQUFxQjtJQUUzQyxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQTBCO1FBQ2xFLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxDQUFDLENBQUM7UUFFakIsTUFBTSxrQkFBa0IsR0FBRyxLQUFLLENBQUMsa0JBQWtCLElBQUksQ0FBQyxDQUFDO1FBQ3pELE1BQU0sVUFBVSxHQUFHO1lBQ2pCLFNBQVMsRUFBRSxLQUFLLENBQUMsa0JBQWtCLEVBQUUsU0FBUyxJQUFJLEVBQUU7WUFDcEQsaUJBQWlCLEVBQUUsS0FBSyxDQUFDLGtCQUFrQixFQUFFLGlCQUFpQixJQUFJLEVBQUU7WUFDcEUsa0JBQWtCLEVBQUUsS0FBSyxDQUFDLGtCQUFrQixFQUFFLGtCQUFrQixJQUFJLEVBQUU7U0FDdkUsQ0FBQztRQUVGLDhCQUE4QjtRQUM5QixJQUFJLENBQUMsVUFBVSxHQUFHLElBQUksR0FBRyxDQUFDLEtBQUssQ0FBQyxJQUFJLEVBQUUsZ0JBQWdCLEVBQUU7WUFDdEQsU0FBUyxFQUFFLHVCQUF1QixLQUFLLENBQUMsV0FBVyxFQUFFO1lBQ3JELFdBQVcsRUFBRSxzQ0FBc0M7U0FDcEQsQ0FBQyxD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QUFTLEVBQUUsY0FBYzs0QkFDekIsVUFBVSxFQUFFLGdCQUFnQjs0QkFDNUIsYUFBYSxFQUFFLEVBQUUsU0FBUyxFQUFFLE1BQU0sQ0FBQyxVQUFVLENBQUMsU0FBUyxFQUFFO3lCQUMxRCxDQUFDO3dCQUNGLGlCQUFpQixFQUFFLElBQUksVUFBVSxDQUFDLE1BQU0sQ0FBQzs0QkFDdkMsU0FBUyxFQUFFLGNBQWM7NEJBQ3pCLFVBQVUsRUFBRSxnQkFBZ0I7NEJBQzVCLGFBQWEsRUFBRSxFQUFFLFNBQVMsRUFBRSxNQUFNLENBQUMsZUFBZSxDQUFDLFNBQVMsRUFBRTt5QkFDL0QsQ0FBQztxQkFDSDtpQkFDRixDQUFDO2FBQ0g7WUFDRCxLQUFLLEVBQUUsQ0FBQztZQUNSLE1BQU0sRUFBRSxDQUFDO1NBQ1YsQ0FBQyxDQUNILENBQUM7UUFFRixPQUFPLFNBQVMsQ0FBQztJQUNuQixDQUFDO0lBRUQ7O09BRUc7SUFDSSxlQUFlLENBQUMsVUFBa0IsRUFBRSxLQUFhLEVBQUUsT0FBd0IsVUFBVSxDQUFDLElBQUksQ0FBQyxLQUFLO1FBQ3JHLE1BQU0sTUFBTSxHQUFHLElBQUksVUFBVSxDQUFDLE1BQU0sQ0FBQztZQUNuQyxTQUFTLEVBQUUsb0JBQW9CO1lBQy9CLFVBQVU7WUFDVixJQUFJO1NBQ0wsQ0FBQyxDQUFDO1FBRUgseURBQXlEO1FBQ3pELDJDQUEyQztJQUM3QyxDQUFDO0lBRUQ7O09BRUc7SUFDSSxnQkFBZ0I7UUFDckIsT0FBTyxJQUFJLENBQUMsVUFBVSxDQUFDLFFBQVEsQ0FBQztJQUNsQyxDQUFDO0NBQ0Y7QUF2WEQsd0NBdVhDIiwic291cmNlc0NvbnRlbnQiOlsiaW1wb3J0ICogYXMgY2RrIGZyb20gJ2F3cy1jZGstbGliJztcbmltcG9ydCAqIGFzIGJ1ZGdldHMgZnJvbSAnYXdzLWNkay1saWIvYXdzLWJ1ZGdldHMnO1xuaW1wb3J0ICogYXMgY2xvdWR3YXRjaCBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY2xvdWR3YXRjaCc7XG5pbXBvcnQgKiBhcyBjbG91ZHdhdGNoQWN0aW9ucyBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY2xvdWR3YXRjaC1hY3Rpb25zJztcbmltcG9ydCAqIGFzIHNucyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc25zJztcbmltcG9ydCAqIGFzIHNuc1N1YnNjcmlwdGlvbnMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNucy1zdWJzY3JpcHRpb25zJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuaW1wb3J0IHsgRHluYW1vREJUYWJsZXMgfSBmcm9tICcuL2R5bmFtb2RiLXRhYmxlcyc7XG5cbi8qKlxuICogQ29uZmlndXJhdGlvbiBwcm9wZXJ0aWVzIGZvciBjb3N0IG1vbml0b3JpbmdcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBDb3N0TW9uaXRvcmluZ1Byb3BzIHtcbiAgLyoqXG4gICAqIEVudmlyb25tZW50IG5hbWVcbiAgICovXG4gIHJlYWRvbmx5IGVudmlyb25tZW50OiAnZGV2JyB8ICdzdGFnaW5nJyB8ICdwcm9kJztcblxuICAvKipcbiAgICogRHluYW1vREIgdGFibGVzIHRvIG1vbml0b3JcbiAgICovXG4gIHJlYWRvbmx5IGR5bmFtb0RCVGFibGVzOiBEeW5hbW9EQlRhYmxlcztcblxuICAvKipcbiAgICogRW1haWwgYWRkcmVzcyBmb3IgY29zdCBhbGVydHNcbiAgICovXG4gIHJlYWRvbmx5IGFsZXJ0RW1haWw/OiBzdHJpbmc7XG5cbiAgLyoqXG4gICAqIE1vbnRobHkgYnVkZ2V0IGxpbWl0IGluIFVTRCAoZGVmYXVsdDogNSlcbiAgICovXG4gIHJlYWRvbmx5IG1vbnRobHlCdWRnZXRMaW1pdD86IG51bWJlcjtcblxuICAvKipcbiAgICogRnJlZSB0aWVyIHRocmVzaG9sZHMgZm9yIGFsZXJ0aW5nXG4gICAqL1xuICByZWFkb25seSBmcmVlVGllclRocmVzaG9sZHM/OiB7XG4gICAgc3RvcmFnZUdCPzogbnVtYmVyOyAvLyBEZWZhdWx0OiAyMEdCICg4MCUgb2YgMjVHQilcbiAgICByZWFkQ2FwYWNpdHlVbml0cz86IG51bWJlcjsgLy8gRGVmYXVsdDogMjAgUkNVICg4MCUgb2YgMjUpXG4gICAgd3JpdGVDYXBhY2l0eVVuaXRzPzogbnVtYmVyOyAvLyBEZWZhdWx0OiAyMCBXQ1UgKDgwJSBvZiAyNSlcbiAgfTtcbn1cblxuLyoqXG4gKiBBIGNvbnN0cnVjdCB0aGF0IHByb3ZpZGVzIGNvbXByZWhlbnNpdmUgY29zdCBtb25pdG9yaW5nIGFuZCBhbGVydGluZyBmb3IgRHluYW1vREJcbiAqIFxuICogRmVhdHVyZXM6XG4gKiAtIEZyZWUgdGllciB1c2FnZSBtb25pdG9yaW5nXG4gKiAtIEJ1ZGdldCBhbGVydHNcbiAqIC0gQ29zdCBkYXNoYm9hcmRcbiAqIC0gRW1haWwgbm90aWZpY2F0aW9uc1xuICogLSBDbG91ZFdhdGNoIGFsYXJtc1xuICogXG4gKiBAZXhhbXBsZVxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgY29zdE1vbml0b3JpbmcgPSBuZXcgQ29zdE1vbml0b3JpbmcodGhpcywgJ0Nvc3RNb25pdG9yaW5nJywge1xuICogICBlbnZpcm9ubWVudDogJ3Byb2QnLFxuICogICBkeW5hbW9EQlRhYmxlczogdGFibGVzLFxuICogICBhbGVydEVtYWlsOiAnYWRtaW5AZXhhbXBsZS5jb20nLFxuICogICBtb250aGx5QnVkZ2V0TGltaXQ6IDEwXG4gKiB9KTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgQ29zdE1vbml0b3JpbmcgZXh0ZW5kcyBDb25zdHJ1Y3Qge1xuICAvKiogU05TIHRvcGljIGZvciBjb3N0IGFsZXJ0cyAqL1xuICBwdWJsaWMgcmVhZG9ubHkgYWxlcnRUb3BpYzogc25zLlRvcGljO1xuXG4gIC8qKiBDbG91ZFdhdGNoIGRhc2hib2FyZCBmb3IgY29zdCBtb25pdG9yaW5nICovXG4gIHB1YmxpYyByZWFkb25seSBkYXNoYm9hcmQ6IGNsb3Vkd2F0Y2guRGFzaGJvYXJkO1xuXG4gIC8qKiBCdWRnZXQgZm9yIG1vbnRobHkgY29zdCB0cmFja2luZyAqL1xuICBwdWJsaWMgcmVhZG9ubHkgYnVkZ2V0OiBidWRnZXRzLkNmbkJ1ZGdldDtcblxuICAvKiogQ2xvdWRXYXRjaCBhbGFybXMgKi9cbiAgcHVibGljIHJlYWRvbmx5IGFsYXJtczogY2xvdWR3YXRjaC5BbGFybVtdO1xuXG4gIGNvbnN0cnVjdG9yKHNjb3BlOiBDb25zdHJ1Y3QsIGlkOiBzdHJpbmcsIHByb3BzOiBDb3N0TW9uaXRvcmluZ1Byb3BzKSB7XG4gICAgc3VwZXIoc2NvcGUsIGlkKTtcblxuICAgIGNvbnN0IG1vbnRobHlCdWRnZXRMaW1pdCA9IHByb3BzLm1vbnRobHlCdWRnZXRMaW1pdCA/PyA1O1xuICAgIGNvbnN0IHRocmVzaG9sZHMgPSB7XG4gICAgICBzdG9yYWdlR0I6IHByb3BzLmZyZWVUaWVyVGhyZXNob2xkcz8uc3RvcmFnZUdCID8/IDIwLFxuICAgICAgcmVhZENhcGFjaXR5VW5pdHM6IHByb3BzLmZyZWVUaWVyVGhyZXNob2xkcz8ucmVhZENhcGFjaXR5VW5pdHMgPz8gMjAsXG4gICAgICB3cml0ZUNhcGFjaXR5VW5pdHM6IHByb3BzLmZyZWVUaWVyVGhyZXNob2xkcz8ud3JpdGVDYXBhY2l0eVVuaXRzID8/IDIwXG4gICAgfTtcblxuICAgIC8vIENyZWF0ZSBTTlMgdG9waWMgZm9yIGFsZXJ0c1xuICAgIHRoaXMuYWxlcnRUb3BpYyA9IG5ldyBzbnMuVG9waWModGhpcywgJ0Nvc3RBbGVydFRvcGljJywge1xuICAgICAgdG9waWNOYW1lOiBgc3J1amFuYS1jb3N0LWFsZXJ0cy0ke3Byb3BzLmVudmlyb25tZW50fWAsXG4gICAgICBkaXNwbGF5TmFtZTogJ1NydWphbmFPbmxpbmUgQ29zdCBNb25pdG9yaW5nIEFsZXJ0cydcbiAgICB9KTtcblxuICAgIC8vIEFkZCBlbWFpbCBzdWJzY3JpcHRpb24gaWYgcHJvdmlkZWRcbiAgICBpZiAocHJvcHMuYWxlcnRFbWFpbCkge1xuICAgICAgdGhpcy5hbGVydFRvcGljLmFkZFN1YnNjcmlwdGlvbihcbiAgICAgICAgbmV3IHNuc1N1YnNjcmlwdGlvbnMuRW1haWxTdWJzY3JpcHRpb24ocHJvcHMuYWxlcnRFbWFpbClcbiAgICAgICk7XG4gICAgfVxuXG4gICAgLy8gQ3JlYXRlIENsb3VkV2F0Y2ggYWxhcm1zIGZvciBmcmVlIHRpZXIgbW9uaXRvcmluZ1xuICAgIHRoaXMuYWxhcm1zID0gdGhpcy5jcmVhdGVGcmVlVGllckFsYXJtcyhwcm9wcy5keW5hbW9EQlRhYmxlcywgdGhyZXNob2xkcyk7XG5cbiAgICAvLyBDcmVhdGUgYnVkZ2V0IGZvciBjb3N0IHRyYWNraW5nXG4gICAgdGhpcy5idWRnZXQgPSB0aGlzLmNyZWF0ZUJ1ZGdldChtb250aGx5QnVkZ2V0TGltaXQsIHByb3BzLmVudmlyb25tZW50KTtcblxuICAgIC8vIENyZWF0ZSBjb3N0IG1vbml0b3JpbmcgZGFzaGJvYXJkXG4gICAgdGhpcy5kYXNoYm9hcmQgPSB0aGlzLmNyZWF0ZUNvc3REYXNoYm9hcmQocHJvcHMuZHluYW1vREJUYWJsZXMsIHByb3BzLmVudmlyb25tZW50KTtcblxuICAgIC8vIEFkZCB0YWdzXG4gICAgY2RrLlRhZ3Mub2YodGhpcykuYWRkKCdDb21wb25lbnQnLCAnQ29zdE1vbml0b3JpbmcnKTtcbiAgICBjZGsuVGFncy5vZih0aGlzKS5hZGQoJ0Vudmlyb25tZW50JywgcHJvcHMuZW52aXJvbm1lbnQpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgQ2xvdWRXYXRjaCBhbGFybXMgZm9yIGZyZWUgdGllciB1c2FnZSBtb25pdG9yaW5nXG4gICAqL1xuICBwcml2YXRlIGNyZWF0ZUZyZWVUaWVyQWxhcm1zKFxuICAgIHRhYmxlczogRHluYW1vREJUYWJsZXMsIFxuICAgIHRocmVzaG9sZHM6IHsgc3RvcmFnZUdCOiBudW1iZXI7IHJlYWRDYXBhY2l0eVVuaXRzOiBudW1iZXI7IHdyaXRlQ2FwYWNpdHlVbml0czogbnVtYmVyIH1cbiAgKTogY2xvdWR3YXRjaC5BbGFybVtdIHtcbiAgICBjb25zdCBhbGFybXM6IGNsb3Vkd2F0Y2guQWxhcm1bXSA9IFtdO1xuXG4gICAgLy8gU3RvcmFnZSBhbGFybSBmb3IgYWxsIHRhYmxlcyBjb21iaW5lZFxuICAgIGNvbnN0IHN0b3JhZ2VBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdGcmVlVGllclN0b3JhZ2VBbGFybScsIHtcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWF0aEV4cHJlc3Npb24oe1xuICAgICAgICBleHByZXNzaW9uOiAnU1VNKFtzb25nc1N0b3JhZ2UsIHVzZXJzU3RvcmFnZSwgY2F0ZWdvcmllc1N0b3JhZ2VdKSAvIDEwMjQgLyAxMDI0IC8gMTAyNCcsIC8vIENvbnZlcnQgdG8gR0JcbiAgICAgICAgdXNpbmdNZXRyaWNzOiB7XG4gICAgICAgICAgc29uZ3NTdG9yYWdlOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0R5bmFtb0RCJyxcbiAgICAgICAgICAgIG1ldHJpY05hbWU6ICdUYWJsZVNpemVCeXRlcycsXG4gICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7IFRhYmxlTmFtZTogdGFibGVzLnNvbmdzVGFibGUudGFibGVOYW1lIH0sXG4gICAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5ob3Vycyg2KVxuICAgICAgICAgIH0pLFxuICAgICAgICAgIHVzZXJzU3RvcmFnZTogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgICBtZXRyaWNOYW1lOiAnVGFibGVTaXplQnl0ZXMnLFxuICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBUYWJsZU5hbWU6IHRhYmxlcy51c2Vyc1RhYmxlLnRhYmxlTmFtZSB9LFxuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24uaG91cnMoNilcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBjYXRlZ29yaWVzU3RvcmFnZTogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgICBtZXRyaWNOYW1lOiAnVGFibGVTaXplQnl0ZXMnLFxuICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBUYWJsZU5hbWU6IHRhYmxlcy5jYXRlZ29yaWVzVGFibGUudGFibGVOYW1lIH0sXG4gICAgICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5ob3Vycyg2KVxuICAgICAgICAgIH0pXG4gICAgICAgIH0sXG4gICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLmhvdXJzKDYpXG4gICAgICB9KSxcbiAgICAgIHRocmVzaG9sZDogdGhyZXNob2xkcy5zdG9yYWdlR0IsXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMSxcbiAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgICAgYWxhcm1EZXNjcmlwdGlvbjogYER5bmFtb0RCIHN0b3JhZ2UgdXNhZ2UgYXBwcm9hY2hpbmcgZnJlZSB0aWVyIGxpbWl0ICgke3RocmVzaG9sZHMuc3RvcmFnZUdCfUdCIG9mIDI1R0IpYFxuICAgIH0pO1xuXG4gICAgLy8gUmVhZCBjYXBhY2l0eSBhbGFybSAoc3VtIGFjcm9zcyBhbGwgdGFibGVzIGFuZCBHU0lzKVxuICAgIGNvbnN0IHJlYWRDYXBhY2l0eUFsYXJtID0gbmV3IGNsb3Vkd2F0Y2guQWxhcm0odGhpcywgJ0ZyZWVUaWVyUmVhZENhcGFjaXR5QWxhcm0nLCB7XG4gICAgICBtZXRyaWM6IG5ldyBjbG91ZHdhdGNoLk1hdGhFeHByZXNzaW9uKHtcbiAgICAgICAgZXhwcmVzc2lvbjogJ1NVTShbc29uZ3NSZWFkLCB1c2Vyc1JlYWQsIGNhdGVnb3JpZXNSZWFkXSknLFxuICAgICAgICB1c2luZ01ldHJpY3M6IHtcbiAgICAgICAgICBzb25nc1JlYWQ6IHRhYmxlcy5zb25nc1RhYmxlLm1ldHJpY0NvbnN1bWVkUmVhZENhcGFjaXR5VW5pdHMoe1xuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bSdcbiAgICAgICAgICB9KSxcbiAgICAgICAgICB1c2Vyc1JlYWQ6IHRhYmxlcy51c2Vyc1RhYmxlLm1ldHJpY0NvbnN1bWVkUmVhZENhcGFjaXR5VW5pdHMoe1xuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bSdcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBjYXRlZ29yaWVzUmVhZDogdGFibGVzLmNhdGVnb3JpZXNUYWJsZS5tZXRyaWNDb25zdW1lZFJlYWRDYXBhY2l0eVVuaXRzKHtcbiAgICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nXG4gICAgICAgICAgfSlcbiAgICAgICAgfSxcbiAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KVxuICAgICAgfSksXG4gICAgICB0aHJlc2hvbGQ6IHRocmVzaG9sZHMucmVhZENhcGFjaXR5VW5pdHMsXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgICAgYWxhcm1EZXNjcmlwdGlvbjogYER5bmFtb0RCIHJlYWQgY2FwYWNpdHkgYXBwcm9hY2hpbmcgZnJlZSB0aWVyIGxpbWl0ICgke3RocmVzaG9sZHMucmVhZENhcGFjaXR5VW5pdHN9IG9mIDI1IFJDVSlgXG4gICAgfSk7XG5cbiAgICAvLyBXcml0ZSBjYXBhY2l0eSBhbGFybSAoc3VtIGFjcm9zcyBhbGwgdGFibGVzIGFuZCBHU0lzKVxuICAgIGNvbnN0IHdyaXRlQ2FwYWNpdHlBbGFybSA9IG5ldyBjbG91ZHdhdGNoLkFsYXJtKHRoaXMsICdGcmVlVGllcldyaXRlQ2FwYWNpdHlBbGFybScsIHtcbiAgICAgIG1ldHJpYzogbmV3IGNsb3Vkd2F0Y2guTWF0aEV4cHJlc3Npb24oe1xuICAgICAgICBleHByZXNzaW9uOiAnU1VNKFtzb25nc1dyaXRlLCB1c2Vyc1dyaXRlLCBjYXRlZ29yaWVzV3JpdGVdKScsXG4gICAgICAgIHVzaW5nTWV0cmljczoge1xuICAgICAgICAgIHNvbmdzV3JpdGU6IHRhYmxlcy5zb25nc1RhYmxlLm1ldHJpY0NvbnN1bWVkV3JpdGVDYXBhY2l0eVVuaXRzKHtcbiAgICAgICAgICAgIHBlcmlvZDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICAgICAgICBzdGF0aXN0aWM6ICdTdW0nXG4gICAgICAgICAgfSksXG4gICAgICAgICAgdXNlcnNXcml0ZTogdGFibGVzLnVzZXJzVGFibGUubWV0cmljQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMoe1xuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bSdcbiAgICAgICAgICB9KSxcbiAgICAgICAgICBjYXRlZ29yaWVzV3JpdGU6IHRhYmxlcy5jYXRlZ29yaWVzVGFibGUubWV0cmljQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMoe1xuICAgICAgICAgICAgcGVyaW9kOiBjZGsuRHVyYXRpb24ubWludXRlcyg1KSxcbiAgICAgICAgICAgIHN0YXRpc3RpYzogJ1N1bSdcbiAgICAgICAgICB9KVxuICAgICAgICB9LFxuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpXG4gICAgICB9KSxcbiAgICAgIHRocmVzaG9sZDogdGhyZXNob2xkcy53cml0ZUNhcGFjaXR5VW5pdHMsXG4gICAgICBldmFsdWF0aW9uUGVyaW9kczogMixcbiAgICAgIHRyZWF0TWlzc2luZ0RhdGE6IGNsb3Vkd2F0Y2guVHJlYXRNaXNzaW5nRGF0YS5OT1RfQlJFQUNISU5HLFxuICAgICAgYWxhcm1EZXNjcmlwdGlvbjogYER5bmFtb0RCIHdyaXRlIGNhcGFjaXR5IGFwcHJvYWNoaW5nIGZyZWUgdGllciBsaW1pdCAoJHt0aHJlc2hvbGRzLndyaXRlQ2FwYWNpdHlVbml0c30gb2YgMjUgV0NVKWBcbiAgICB9KTtcblxuICAgIC8vIFNpbXBsaWZpZWQgdGhyb3R0bGluZyBhbGFybSAtIGp1c3QgbW9uaXRvciBtYWluIHRhYmxlIHRvIGF2b2lkIG1ldHJpYyBJRCBjb25mbGljdHNcbiAgICBjb25zdCB0aHJvdHRsaW5nQWxhcm0gPSBuZXcgY2xvdWR3YXRjaC5BbGFybSh0aGlzLCAnRHluYW1vREJUaHJvdHRsaW5nQWxhcm0nLCB7XG4gICAgICBtZXRyaWM6IHRhYmxlcy5zb25nc1RhYmxlLm1ldHJpY1Rocm90dGxlZFJlcXVlc3RzRm9yT3BlcmF0aW9uKCdQdXRJdGVtJywge1xuICAgICAgICBwZXJpb2Q6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgICBzdGF0aXN0aWM6ICdTdW0nXG4gICAgICB9KSxcbiAgICAgIHRocmVzaG9sZDogNSwgLy8gQWxlcnQgb24gYW55IHRocm90dGxpbmdcbiAgICAgIGV2YWx1YXRpb25QZXJpb2RzOiAxLFxuICAgICAgdHJlYXRNaXNzaW5nRGF0YTogY2xvdWR3YXRjaC5UcmVhdE1pc3NpbmdEYXRhLk5PVF9CUkVBQ0hJTkcsXG4gICAgICBhbGFybURlc2NyaXB0aW9uOiAnRHluYW1vREIgcmVxdWVzdHMgYXJlIGJlaW5nIHRocm90dGxlZCAtIG1heSBuZWVkIGNhcGFjaXR5IGFkanVzdG1lbnQnXG4gICAgfSk7XG5cbiAgICBhbGFybXMucHVzaChzdG9yYWdlQWxhcm0sIHJlYWRDYXBhY2l0eUFsYXJtLCB3cml0ZUNhcGFjaXR5QWxhcm0sIHRocm90dGxpbmdBbGFybSk7XG5cbiAgICAvLyBBZGQgU05TIGFjdGlvbnMgdG8gYWxsIGFsYXJtc1xuICAgIGFsYXJtcy5mb3JFYWNoKGFsYXJtID0+IHtcbiAgICAgIGFsYXJtLmFkZEFsYXJtQWN0aW9uKG5ldyBjbG91ZHdhdGNoQWN0aW9ucy5TbnNBY3Rpb24odGhpcy5hbGVydFRvcGljKSk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gYWxhcm1zO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBidWRnZXQgZm9yIG1vbnRobHkgY29zdCB0cmFja2luZ1xuICAgKi9cbiAgcHJpdmF0ZSBjcmVhdGVCdWRnZXQobW9udGhseUxpbWl0OiBudW1iZXIsIGVudmlyb25tZW50OiBzdHJpbmcpOiBidWRnZXRzLkNmbkJ1ZGdldCB7XG4gICAgcmV0dXJuIG5ldyBidWRnZXRzLkNmbkJ1ZGdldCh0aGlzLCAnTW9udGhseUJ1ZGdldCcsIHtcbiAgICAgIGJ1ZGdldDoge1xuICAgICAgICBidWRnZXROYW1lOiBgU3J1amFuYU9ubGluZS0ke2Vudmlyb25tZW50fS1Nb250aGx5LUJ1ZGdldGAsXG4gICAgICAgIGJ1ZGdldExpbWl0OiB7XG4gICAgICAgICAgYW1vdW50OiBtb250aGx5TGltaXQsXG4gICAgICAgICAgdW5pdDogJ1VTRCdcbiAgICAgICAgfSxcbiAgICAgICAgdGltZVVuaXQ6ICdNT05USExZJyxcbiAgICAgICAgYnVkZ2V0VHlwZTogJ0NPU1QnLFxuICAgICAgICBjb3N0RmlsdGVyczoge1xuICAgICAgICAgIFNlcnZpY2U6IFsnQW1hem9uIER5bmFtb0RCJywgJ0FXUyBMYW1iZGEnLCAnQW1hem9uIFMzJywgJ0FtYXpvbiBBUEkgR2F0ZXdheSddXG4gICAgICAgIH1cbiAgICAgIH0sXG4gICAgICBub3RpZmljYXRpb25zV2l0aFN1YnNjcmliZXJzOiBbXG4gICAgICAgIHtcbiAgICAgICAgICBub3RpZmljYXRpb246IHtcbiAgICAgICAgICAgIG5vdGlmaWNhdGlvblR5cGU6ICdBQ1RVQUwnLFxuICAgICAgICAgICAgY29tcGFyaXNvbk9wZXJhdG9yOiAnR1JFQVRFUl9USEFOJyxcbiAgICAgICAgICAgIHRocmVzaG9sZDogODAsIC8vIEFsZXJ0IGF0IDgwJSBvZiBidWRnZXRcbiAgICAgICAgICAgIHRocmVzaG9sZFR5cGU6ICdQRVJDRU5UQUdFJ1xuICAgICAgICAgIH0sXG4gICAgICAgICAgc3Vic2NyaWJlcnM6IFtcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgc3Vic2NyaXB0aW9uVHlwZTogJ1NOUycsXG4gICAgICAgICAgICAgIGFkZHJlc3M6IHRoaXMuYWxlcnRUb3BpYy50b3BpY0FyblxuICAgICAgICAgICAgfVxuICAgICAgICAgIF1cbiAgICAgICAgfSxcbiAgICAgICAge1xuICAgICAgICAgIG5vdGlmaWNhdGlvbjoge1xuICAgICAgICAgICAgbm90aWZpY2F0aW9uVHlwZTogJ0ZPUkVDQVNURUQnLFxuICAgICAgICAgICAgY29tcGFyaXNvbk9wZXJhdG9yOiAnR1JFQVRFUl9USEFOJyxcbiAgICAgICAgICAgIHRocmVzaG9sZDogMTAwLCAvLyBBbGVydCB3aGVuIGZvcmVjYXN0ZWQgdG8gZXhjZWVkIGJ1ZGdldFxuICAgICAgICAgICAgdGhyZXNob2xkVHlwZTogJ1BFUkNFTlRBR0UnXG4gICAgICAgICAgfSxcbiAgICAgICAgICBzdWJzY3JpYmVyczogW1xuICAgICAgICAgICAge1xuICAgICAgICAgICAgICBzdWJzY3JpcHRpb25UeXBlOiAnU05TJyxcbiAgICAgICAgICAgICAgYWRkcmVzczogdGhpcy5hbGVydFRvcGljLnRvcGljQXJuXG4gICAgICAgICAgICB9XG4gICAgICAgICAgXVxuICAgICAgICB9XG4gICAgICBdXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGNvbXByZWhlbnNpdmUgY29zdCBtb25pdG9yaW5nIGRhc2hib2FyZFxuICAgKi9cbiAgcHJpdmF0ZSBjcmVhdGVDb3N0RGFzaGJvYXJkKHRhYmxlczogRHluYW1vREJUYWJsZXMsIGVudmlyb25tZW50OiBzdHJpbmcpOiBjbG91ZHdhdGNoLkRhc2hib2FyZCB7XG4gICAgY29uc3QgZGFzaGJvYXJkID0gbmV3IGNsb3Vkd2F0Y2guRGFzaGJvYXJkKHRoaXMsICdDb3N0TW9uaXRvcmluZ0Rhc2hib2FyZCcsIHtcbiAgICAgIGRhc2hib2FyZE5hbWU6IGBTcnVqYW5hT25saW5lLSR7ZW52aXJvbm1lbnR9LUNvc3QtTW9uaXRvcmluZ2AsXG4gICAgICBkZWZhdWx0SW50ZXJ2YWw6IGNkay5EdXJhdGlvbi5ob3VycygxKVxuICAgIH0pO1xuXG4gICAgLy8gRnJlZSB0aWVyIHVzYWdlIHdpZGdldHNcbiAgICBkYXNoYm9hcmQuYWRkV2lkZ2V0cyhcbiAgICAgIC8vIFN0b3JhZ2UgdXNhZ2VcbiAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgdGl0bGU6ICdEeW5hbW9EQiBTdG9yYWdlIFVzYWdlIChGcmVlIFRpZXI6IDI1R0IpJyxcbiAgICAgICAgbGVmdDogW1xuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLk1hdGhFeHByZXNzaW9uKHtcbiAgICAgICAgICAgIGV4cHJlc3Npb246ICdTVU0oW3NvbmdzU3RvcmFnZSwgdXNlcnNTdG9yYWdlLCBjYXRlZ29yaWVzU3RvcmFnZV0pIC8gMTAyNCAvIDEwMjQgLyAxMDI0JyxcbiAgICAgICAgICAgIHVzaW5nTWV0cmljczoge1xuICAgICAgICAgICAgICBzb25nc1N0b3JhZ2U6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0R5bmFtb0RCJyxcbiAgICAgICAgICAgICAgICBtZXRyaWNOYW1lOiAnVGFibGVTaXplQnl0ZXMnLFxuICAgICAgICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgVGFibGVOYW1lOiB0YWJsZXMuc29uZ3NUYWJsZS50YWJsZU5hbWUgfVxuICAgICAgICAgICAgICB9KSxcbiAgICAgICAgICAgICAgdXNlcnNTdG9yYWdlOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ1RhYmxlU2l6ZUJ5dGVzJyxcbiAgICAgICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7IFRhYmxlTmFtZTogdGFibGVzLnVzZXJzVGFibGUudGFibGVOYW1lIH1cbiAgICAgICAgICAgICAgfSksXG4gICAgICAgICAgICAgIGNhdGVnb3JpZXNTdG9yYWdlOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ1RhYmxlU2l6ZUJ5dGVzJyxcbiAgICAgICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7IFRhYmxlTmFtZTogdGFibGVzLmNhdGVnb3JpZXNUYWJsZS50YWJsZU5hbWUgfVxuICAgICAgICAgICAgICB9KVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGxhYmVsOiAnVG90YWwgU3RvcmFnZSAoR0IpJ1xuICAgICAgICAgIH0pXG4gICAgICAgIF0sXG4gICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgaGVpZ2h0OiA2XG4gICAgICB9KSxcblxuICAgICAgLy8gUmVhZCBjYXBhY2l0eSB1c2FnZVxuICAgICAgbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgICB0aXRsZTogJ0R5bmFtb0RCIFJlYWQgQ2FwYWNpdHkgVXNhZ2UgKEZyZWUgVGllcjogMjUgUkNVKScsXG4gICAgICAgIGxlZnQ6IFtcbiAgICAgICAgICB0YWJsZXMuc29uZ3NUYWJsZS5tZXRyaWNDb25zdW1lZFJlYWRDYXBhY2l0eVVuaXRzKHsgbGFiZWw6ICdTb25ncyBUYWJsZScgfSksXG4gICAgICAgICAgdGFibGVzLnVzZXJzVGFibGUubWV0cmljQ29uc3VtZWRSZWFkQ2FwYWNpdHlVbml0cyh7IGxhYmVsOiAnVXNlcnMgVGFibGUnIH0pLFxuICAgICAgICAgIHRhYmxlcy5jYXRlZ29yaWVzVGFibGUubWV0cmljQ29uc3VtZWRSZWFkQ2FwYWNpdHlVbml0cyh7IGxhYmVsOiAnQ2F0ZWdvcmllcyBUYWJsZScgfSlcbiAgICAgICAgXSxcbiAgICAgICAgd2lkdGg6IDEyLFxuICAgICAgICBoZWlnaHQ6IDZcbiAgICAgIH0pLFxuXG4gICAgICAvLyBXcml0ZSBjYXBhY2l0eSB1c2FnZVxuICAgICAgbmV3IGNsb3Vkd2F0Y2guR3JhcGhXaWRnZXQoe1xuICAgICAgICB0aXRsZTogJ0R5bmFtb0RCIFdyaXRlIENhcGFjaXR5IFVzYWdlIChGcmVlIFRpZXI6IDI1IFdDVSknLFxuICAgICAgICBsZWZ0OiBbXG4gICAgICAgICAgdGFibGVzLnNvbmdzVGFibGUubWV0cmljQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMoeyBsYWJlbDogJ1NvbmdzIFRhYmxlJyB9KSxcbiAgICAgICAgICB0YWJsZXMudXNlcnNUYWJsZS5tZXRyaWNDb25zdW1lZFdyaXRlQ2FwYWNpdHlVbml0cyh7IGxhYmVsOiAnVXNlcnMgVGFibGUnIH0pLFxuICAgICAgICAgIHRhYmxlcy5jYXRlZ29yaWVzVGFibGUubWV0cmljQ29uc3VtZWRXcml0ZUNhcGFjaXR5VW5pdHMoeyBsYWJlbDogJ0NhdGVnb3JpZXMgVGFibGUnIH0pXG4gICAgICAgIF0sXG4gICAgICAgIHdpZHRoOiAxMixcbiAgICAgICAgaGVpZ2h0OiA2XG4gICAgICB9KSxcblxuICAgICAgLy8gU2ltcGxpZmllZCB0aHJvdHRsaW5nIG1ldHJpY3MgLSBqdXN0IG1vbml0b3Igb25lIG9wZXJhdGlvbiB0byBhdm9pZCBJRCBjb25mbGljdHNcbiAgICAgIG5ldyBjbG91ZHdhdGNoLkdyYXBoV2lkZ2V0KHtcbiAgICAgICAgdGl0bGU6ICdEeW5hbW9EQiBUaHJvdHRsZWQgUmVxdWVzdHMgKFB1dEl0ZW0pJyxcbiAgICAgICAgbGVmdDogW1xuICAgICAgICAgIHRhYmxlcy5zb25nc1RhYmxlLm1ldHJpY1Rocm90dGxlZFJlcXVlc3RzRm9yT3BlcmF0aW9uKCdQdXRJdGVtJywgeyBsYWJlbDogJ1NvbmdzIFRhYmxlJyB9KSxcbiAgICAgICAgICB0YWJsZXMudXNlcnNUYWJsZS5tZXRyaWNUaHJvdHRsZWRSZXF1ZXN0c0Zvck9wZXJhdGlvbignUHV0SXRlbScsIHsgbGFiZWw6ICdVc2VycyBUYWJsZScgfSksXG4gICAgICAgICAgdGFibGVzLmNhdGVnb3JpZXNUYWJsZS5tZXRyaWNUaHJvdHRsZWRSZXF1ZXN0c0Zvck9wZXJhdGlvbignUHV0SXRlbScsIHsgbGFiZWw6ICdDYXRlZ29yaWVzIFRhYmxlJyB9KVxuICAgICAgICBdLFxuICAgICAgICB3aWR0aDogMTIsXG4gICAgICAgIGhlaWdodDogNlxuICAgICAgfSlcbiAgICApO1xuXG4gICAgLy8gQWRkIHNpbmdsZSB2YWx1ZSB3aWRnZXRzIGZvciBjdXJyZW50IHVzYWdlXG4gICAgZGFzaGJvYXJkLmFkZFdpZGdldHMoXG4gICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgIHRpdGxlOiAnQ3VycmVudCBTdG9yYWdlIFVzYWdlJyxcbiAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLk1hdGhFeHByZXNzaW9uKHtcbiAgICAgICAgICAgIGV4cHJlc3Npb246ICdTVU0oW3NvbmdzU3RvcmFnZSwgdXNlcnNTdG9yYWdlLCBjYXRlZ29yaWVzU3RvcmFnZV0pIC8gMTAyNCAvIDEwMjQgLyAxMDI0JyxcbiAgICAgICAgICAgIHVzaW5nTWV0cmljczoge1xuICAgICAgICAgICAgICBzb25nc1N0b3JhZ2U6IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICAgICAgICAgICAgbmFtZXNwYWNlOiAnQVdTL0R5bmFtb0RCJyxcbiAgICAgICAgICAgICAgICBtZXRyaWNOYW1lOiAnVGFibGVTaXplQnl0ZXMnLFxuICAgICAgICAgICAgICAgIGRpbWVuc2lvbnNNYXA6IHsgVGFibGVOYW1lOiB0YWJsZXMuc29uZ3NUYWJsZS50YWJsZU5hbWUgfVxuICAgICAgICAgICAgICB9KSxcbiAgICAgICAgICAgICAgdXNlcnNTdG9yYWdlOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ1RhYmxlU2l6ZUJ5dGVzJyxcbiAgICAgICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7IFRhYmxlTmFtZTogdGFibGVzLnVzZXJzVGFibGUudGFibGVOYW1lIH1cbiAgICAgICAgICAgICAgfSksXG4gICAgICAgICAgICAgIGNhdGVnb3JpZXNTdG9yYWdlOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ1RhYmxlU2l6ZUJ5dGVzJyxcbiAgICAgICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7IFRhYmxlTmFtZTogdGFibGVzLmNhdGVnb3JpZXNUYWJsZS50YWJsZU5hbWUgfVxuICAgICAgICAgICAgICB9KVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH0pXG4gICAgICAgIF0sXG4gICAgICAgIHdpZHRoOiA2LFxuICAgICAgICBoZWlnaHQ6IDNcbiAgICAgIH0pLFxuXG4gICAgICBuZXcgY2xvdWR3YXRjaC5TaW5nbGVWYWx1ZVdpZGdldCh7XG4gICAgICAgIHRpdGxlOiAnRnJlZSBUaWVyIFJlbWFpbmluZyAoR0IpJyxcbiAgICAgICAgbWV0cmljczogW1xuICAgICAgICAgIG5ldyBjbG91ZHdhdGNoLk1hdGhFeHByZXNzaW9uKHtcbiAgICAgICAgICAgIGV4cHJlc3Npb246ICcyNSAtIChTVU0oW3NvbmdzU3RvcmFnZSwgdXNlcnNTdG9yYWdlLCBjYXRlZ29yaWVzU3RvcmFnZV0pIC8gMTAyNCAvIDEwMjQgLyAxMDI0KScsXG4gICAgICAgICAgICB1c2luZ01ldHJpY3M6IHtcbiAgICAgICAgICAgICAgc29uZ3NTdG9yYWdlOiBuZXcgY2xvdWR3YXRjaC5NZXRyaWMoe1xuICAgICAgICAgICAgICAgIG5hbWVzcGFjZTogJ0FXUy9EeW5hbW9EQicsXG4gICAgICAgICAgICAgICAgbWV0cmljTmFtZTogJ1RhYmxlU2l6ZUJ5dGVzJyxcbiAgICAgICAgICAgICAgICBkaW1lbnNpb25zTWFwOiB7IFRhYmxlTmFtZTogdGFibGVzLnNvbmdzVGFibGUudGFibGVOYW1lIH1cbiAgICAgICAgICAgICAgfSksXG4gICAgICAgICAgICAgIHVzZXJzU3RvcmFnZTogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRHluYW1vREInLFxuICAgICAgICAgICAgICAgIG1ldHJpY05hbWU6ICdUYWJsZVNpemVCeXRlcycsXG4gICAgICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBUYWJsZU5hbWU6IHRhYmxlcy51c2Vyc1RhYmxlLnRhYmxlTmFtZSB9XG4gICAgICAgICAgICAgIH0pLFxuICAgICAgICAgICAgICBjYXRlZ29yaWVzU3RvcmFnZTogbmV3IGNsb3Vkd2F0Y2guTWV0cmljKHtcbiAgICAgICAgICAgICAgICBuYW1lc3BhY2U6ICdBV1MvRHluYW1vREInLFxuICAgICAgICAgICAgICAgIG1ldHJpY05hbWU6ICdUYWJsZVNpemVCeXRlcycsXG4gICAgICAgICAgICAgICAgZGltZW5zaW9uc01hcDogeyBUYWJsZU5hbWU6IHRhYmxlcy5jYXRlZ29yaWVzVGFibGUudGFibGVOYW1lIH1cbiAgICAgICAgICAgICAgfSlcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9KVxuICAgICAgICBdLFxuICAgICAgICB3aWR0aDogNixcbiAgICAgICAgaGVpZ2h0OiAzXG4gICAgICB9KVxuICAgICk7XG5cbiAgICByZXR1cm4gZGFzaGJvYXJkO1xuICB9XG5cbiAgLyoqXG4gICAqIEFkZHMgYSBjdXN0b20gbWV0cmljIGZvciB0cmFja2luZyBhcHBsaWNhdGlvbi1zcGVjaWZpYyBjb3N0c1xuICAgKi9cbiAgcHVibGljIGFkZEN1c3RvbU1ldHJpYyhtZXRyaWNOYW1lOiBzdHJpbmcsIHZhbHVlOiBudW1iZXIsIHVuaXQ6IGNsb3Vkd2F0Y2guVW5pdCA9IGNsb3Vkd2F0Y2guVW5pdC5DT1VOVCk6IHZvaWQge1xuICAgIGNvbnN0IG1ldHJpYyA9IG5ldyBjbG91ZHdhdGNoLk1ldHJpYyh7XG4gICAgICBuYW1lc3BhY2U6ICdTcnVqYW5hT25saW5lL0Nvc3QnLFxuICAgICAgbWV0cmljTmFtZSxcbiAgICAgIHVuaXRcbiAgICB9KTtcblxuICAgIC8vIFlvdSBjYW4gcHVibGlzaCB0aGlzIG1ldHJpYyBmcm9tIHlvdXIgYXBwbGljYXRpb24gY29kZVxuICAgIC8vIHVzaW5nIEFXUyBTREsgQ2xvdWRXYXRjaC5wdXRNZXRyaWNEYXRhKClcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBhbGVydCB0b3BpYyBBUk4gZm9yIGV4dGVybmFsIGludGVncmF0aW9uc1xuICAgKi9cbiAgcHVibGljIGdldEFsZXJ0VG9waWNBcm4oKTogc3RyaW5nIHtcbiAgICByZXR1cm4gdGhpcy5hbGVydFRvcGljLnRvcGljQXJuO1xuICB9XG59Il19