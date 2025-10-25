# DynamoDB Production Setup Guide

## Overview

This document provides step-by-step instructions for deploying the song management system with DynamoDB in production.

## Current Status ✅

The system has been successfully migrated to DynamoDB with the following benefits:

- **Cost Optimization**: Leveraging DynamoDB's permanent free tier (25GB storage, 25 RCU/WCU)
- **AWS Integration**: Native AWS service integration with Lambda
- **Scalability**: Auto-scaling capabilities built-in
- **Performance**: Single-digit millisecond latency
- **Reliability**: 99.99% availability SLA

## DynamoDB Table Configuration

### Tables Created

1. **SrujanaOnline-Songs** - Main songs table
   - Partition Key: `PK` (Song ID)
   - Sort Key: `SK` (Always "SONG")
   - GSI1: Category-based queries
   - GSI2: User-based queries

2. **SrujanaOnline-Users** - Users table
   - Partition Key: `PK` (User ID)
   - Sort Key: `SK` (Always "USER")
   - GSI1: Email-based queries

### Capacity Configuration

**Free Tier Optimized:**
```typescript
{
  BillingMode: 'PROVISIONED',
  ProvisionedThroughput: {
    ReadCapacityUnits: 5,  // Within 25 RCU limit
    WriteCapacityUnits: 5  // Within 25 WCU limit
  }
}
```

## Production Deployment Requirements

### 1. AWS Credentials and Permissions

Ensure the Lambda execution role has the following DynamoDB permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:Scan",
        "dynamodb:BatchGetItem",
        "dynamodb:BatchWriteItem"
      ],
      "Resource": [
        "arn:aws:dynamodb:*:*:table/SrujanaOnline-*",
        "arn:aws:dynamodb:*:*:table/SrujanaOnline-*/index/*"
      ]
    }
  ]
}
```

### 2. Environment Variables for Production

```bash
# Required
NODE_ENV=production
AWS_REGION=ap-south-1
JWT_SECRET=<generate-new-production-secret>

# Optional
LOG_LEVEL=info
CORS_ORIGIN=https://your-production-domain.com
```

### 3. DynamoDB Monitoring and Alerts

Configure CloudWatch monitoring for:

1. **Throttling Events**
   - ReadThrottledEvents > 0
   - WriteThrottledEvents > 0

2. **Capacity Utilization**
   - ConsumedReadCapacityUnits > 80% of provisioned
   - ConsumedWriteCapacityUnits > 80% of provisioned

3. **Error Rates**
   - SystemErrors > 0
   - UserErrors > threshold

### 4. Cost Monitoring

**Free Tier Limits:**
- Storage: 25 GB
- Read Capacity: 25 RCU (eventually consistent)
- Write Capacity: 25 WCU
- Global Secondary Indexes: 25 RCU/WCU each

**Monitoring Setup:**
```bash
# Set up cost alerts
aws budgets create-budget --account-id YOUR_ACCOUNT_ID --budget '{
  "BudgetName": "DynamoDB-Monthly-Budget",
  "BudgetLimit": {
    "Amount": "10.00",
    "Unit": "USD"
  },
  "TimeUnit": "MONTHLY",
  "BudgetType": "COST"
}'
```

## Performance Optimization

### 1. Query Patterns

**Efficient Patterns:**
- Use partition key for direct access
- Use GSI for category/user-based queries
- Implement pagination with LastEvaluatedKey

**Avoid:**
- Full table scans without filters
- Hot partitions (uneven access patterns)
- Large item sizes (>400KB)

### 2. Connection Optimization

The AWS SDK automatically handles connection pooling and retries:

```typescript
// Optimized DynamoDB client configuration
const dynamoDBClient = new DynamoDBClient({
  region: process.env.AWS_REGION,
  maxAttempts: 3,
  retryMode: 'adaptive'
});
```

### 3. Caching Strategy

- Use DynamoDB DAX for microsecond latency (if needed)
- Implement application-level caching for frequently accessed data
- Cache category statistics and user counts

## Security Best Practices

### 1. IAM Policies
- Use least privilege principle
- Separate read/write permissions
- Use resource-specific ARNs

### 2. Data Encryption
- Encryption at rest: Enabled by default
- Encryption in transit: HTTPS/TLS
- Client-side encryption for sensitive data

### 3. Access Patterns
- Validate all input data
- Implement rate limiting
- Use condition expressions for data integrity

## Deployment Commands

### 1. Deploy Infrastructure
```bash
# Set environment variables
export AWS_REGION="ap-south-1"
export JWT_SECRET="your-super-secret-jwt-key-at-least-32-characters"

# Deploy CDK stack
cd cdk
yarn install
yarn build
cdk deploy --all
```

### 2. Verify Deployment
```bash
# Test DynamoDB connectivity
yarn test:dynamodb

# Run API validation
yarn test:api

# Comprehensive validation
yarn test:essential
```

### 3. Monitor Deployment
```bash
# Check CloudWatch logs
aws logs describe-log-groups --log-group-name-prefix "/aws/lambda/SrujanaOnline"

# Monitor DynamoDB metrics
aws cloudwatch get-metric-statistics \
  --namespace AWS/DynamoDB \
  --metric-name ConsumedReadCapacityUnits \
  --dimensions Name=TableName,Value=SrujanaOnline-Songs \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-01T23:59:59Z \
  --period 3600 \
  --statistics Sum
```

## Troubleshooting

### Common Issues

1. **Throttling Errors**
   - Increase provisioned capacity
   - Implement exponential backoff
   - Check for hot partitions

2. **Item Size Exceeded**
   - Reduce item size (<400KB)
   - Store large data in S3
   - Use compression for text data

3. **GSI Throttling**
   - Monitor GSI capacity separately
   - Optimize query patterns
   - Consider sparse indexes

### Performance Monitoring

```bash
# Check table metrics
aws dynamodb describe-table --table-name SrujanaOnline-Songs

# Monitor capacity utilization
aws cloudwatch get-metric-statistics \
  --namespace AWS/DynamoDB \
  --metric-name ProvisionedReadCapacityUnits \
  --dimensions Name=TableName,Value=SrujanaOnline-Songs
```

## Backup and Recovery

### 1. Point-in-Time Recovery
```bash
# Enable PITR
aws dynamodb update-continuous-backups \
  --table-name SrujanaOnline-Songs \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true
```

### 2. On-Demand Backups
```bash
# Create backup
aws dynamodb create-backup \
  --table-name SrujanaOnline-Songs \
  --backup-name SrujanaOnline-Songs-$(date +%Y%m%d)
```

## Migration Validation

### Data Integrity Checks
- Verify all songs are accessible
- Test search functionality
- Validate user authentication
- Check admin dashboard statistics

### Performance Validation
- Response times < 200ms for queries
- Successful handling of concurrent requests
- Proper error handling and retries

## Next Steps

1. ✅ **Complete**: DynamoDB tables created and configured
2. ✅ **Complete**: Application migrated to DynamoDB services
3. ✅ **Complete**: Production deployment scripts updated
4. 🔄 **Next**: Monitor production metrics and optimize as needed
5. 🔄 **Next**: Implement advanced features (caching, analytics)

---

**Status**: DynamoDB production deployment ready ✅
**Last Updated**: $(date)
**Migration Status**: Complete - All MongoDB dependencies removed