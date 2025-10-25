# SrujanaOnline Production Runbook

## Overview
This runbook provides operational procedures for maintaining the SrujanaOnline production environment deployed on AWS.

## Architecture Summary
- **Frontend**: React app hosted on S3 + CloudFront
- **Backend**: Node.js Lambda function with API Gateway
- **Database**: DynamoDB with free tier optimization
- **Storage**: S3 for file uploads
- **Monitoring**: CloudWatch dashboards, alarms, and budgets

## Production URLs
- **Frontend**: https://dncv8b516y1s6.cloudfront.net
- **API**: https://uo5xitzt09.execute-api.ap-south-1.amazonaws.com/prod/
- **Health Check**: https://uo5xitzt09.execute-api.ap-south-1.amazonaws.com/prod/health

## Monitoring and Alerting

### CloudWatch Dashboard
- **Name**: SrujanaOnline-prod-Cost-Monitoring
- **URL**: https://ap-south-1.console.aws.amazon.com/cloudwatch/home?region=ap-south-1#dashboards:name=SrujanaOnline-prod-Cost-Monitoring

### Active Alarms
1. **DynamoDB Throttling Alarm** - Monitors request throttling
2. **Free Tier Read Capacity Alarm** - Alerts at 80% of 25 RCU limit
3. **Free Tier Write Capacity Alarm** - Alerts at 80% of 25 WCU limit
4. **Free Tier Storage Alarm** - Alerts at 80% of 25GB limit

### Budget Monitoring
- **Budget Name**: SrujanaOnline-prod-Monthly-Budget
- **Limit**: $10.00 USD per month
- **Alerts**: 80% actual, 100% forecasted

## DynamoDB Tables
- **Songs**: SrujanaOnline-Songs-prod
- **Users**: SrujanaOnline-Users-prod  
- **Categories**: SrujanaOnline-Categories-prod

## Common Operations

### 1. Check Application Health
```bash
curl -s "https://uo5xitzt09.execute-api.ap-south-1.amazonaws.com/prod/health"
```

### 2. Monitor DynamoDB Usage
```bash
# Check table metrics
aws dynamodb describe-table --table-name SrujanaOnline-Songs-prod --region ap-south-1

# Check consumed capacity
aws logs filter-log-events --log-group-name /aws/lambda/srujana-online-api-prod-* --region ap-south-1 --start-time $(date -d '1 hour ago' +%s)000
```

### 3. View Lambda Logs
```bash
# List log groups
aws logs describe-log-groups --region ap-south-1 --log-group-name-prefix "/aws/lambda/srujana-online-api"

# Get latest log stream
aws logs describe-log-streams --region ap-south-1 --log-group-name "/aws/lambda/srujana-online-api-prod-*" --order-by LastEventTime --descending --max-items 1

# View recent logs
aws logs get-log-events --region ap-south-1 --log-group-name "/aws/lambda/srujana-online-api-prod-*" --log-stream-name "STREAM_NAME"
```

### 4. Check CloudWatch Alarms
```bash
aws cloudwatch describe-alarms --region ap-south-1 --alarm-names $(aws cloudwatch describe-alarms --region ap-south-1 --query 'MetricAlarms[?contains(AlarmName, `SrujanaOnline`)].AlarmName' --output text)
```

### 5. Monitor Costs
```bash
# Check current month costs
aws ce get-cost-and-usage --time-period Start=$(date +%Y-%m-01),End=$(date +%Y-%m-%d) --granularity MONTHLY --metrics BlendedCost --group-by Type=DIMENSION,Key=SERVICE

# Check budget status
aws budgets describe-budget --account-id 240191057233 --budget-name "SrujanaOnline-prod-Monthly-Budget"
```

## Troubleshooting

### Lambda Function Issues
1. **Check function status**:
   ```bash
   aws lambda get-function --function-name srujana-online-api-prod-* --region ap-south-1
   ```

2. **View recent errors**:
   ```bash
   aws logs filter-log-events --log-group-name /aws/lambda/srujana-online-api-prod-* --region ap-south-1 --filter-pattern "ERROR" --start-time $(date -d '1 hour ago' +%s)000
   ```

3. **Test function directly**:
   ```bash
   aws lambda invoke --function-name srujana-online-api-prod-* --region ap-south-1 --payload '{"httpMethod":"GET","path":"/health"}' response.json
   ```

### DynamoDB Issues
1. **Check table status**:
   ```bash
   aws dynamodb describe-table --table-name SrujanaOnline-Songs-prod --region ap-south-1 --query 'Table.TableStatus'
   ```

2. **Monitor throttling**:
   ```bash
   aws cloudwatch get-metric-statistics --namespace AWS/DynamoDB --metric-name ThrottledRequests --dimensions Name=TableName,Value=SrujanaOnline-Songs-prod --start-time $(date -d '1 hour ago' -u +%Y-%m-%dT%H:%M:%S) --end-time $(date -u +%Y-%m-%dT%H:%M:%S) --period 300 --statistics Sum --region ap-south-1
   ```

### Frontend Issues
1. **Check CloudFront distribution**:
   ```bash
   aws cloudfront get-distribution --id E3C9GDNQXHV78Z
   ```

2. **Invalidate CloudFront cache**:
   ```bash
   aws cloudfront create-invalidation --distribution-id E3C9GDNQXHV78Z --paths "/*"
   ```

## Maintenance Tasks

### Weekly
- [ ] Review CloudWatch alarms and resolve any issues
- [ ] Check budget usage and cost trends
- [ ] Review Lambda function performance metrics
- [ ] Verify DynamoDB free tier usage

### Monthly  
- [ ] Review and analyze cost reports
- [ ] Update budget thresholds if needed
- [ ] Review security groups and access policies
- [ ] Check for AWS service updates and patches

### Quarterly
- [ ] Review and optimize DynamoDB table design
- [ ] Analyze performance trends and optimize
- [ ] Review backup and disaster recovery procedures
- [ ] Update documentation and runbooks

## Emergency Contacts
- **AWS Support**: Use AWS Support Center
- **Development Team**: [Add team contact information]

## Escalation Procedures
1. **Service Degradation**: Check CloudWatch alarms and Lambda logs
2. **Cost Overruns**: Review budget alerts and identify cost drivers
3. **Security Issues**: Follow AWS security incident response procedures
4. **Data Issues**: Check DynamoDB table integrity and backup status

## Backup and Recovery
- **DynamoDB**: Point-in-time recovery disabled for cost optimization
- **S3 Files**: Versioning disabled for cost optimization
- **Lambda Code**: Stored in CDK deployment artifacts

## Performance Baselines
- **API Response Time**: < 1000ms for health checks
- **Lambda Cold Start**: < 3000ms
- **DynamoDB Read/Write**: < 100ms
- **Frontend Load Time**: < 5000ms

## Cost Optimization
- **DynamoDB**: Using provisioned capacity within free tier (5 RCU/WCU per table)
- **Lambda**: Optimized memory (256MB) and timeout (30s)
- **S3**: Standard storage class with lifecycle policies
- **CloudFront**: Price class 100 (North America and Europe only)

## Security Considerations
- **API Gateway**: CORS enabled for frontend domain
- **Lambda**: Minimal IAM permissions
- **DynamoDB**: Encryption at rest enabled
- **S3**: Block public access enabled
- **CloudFront**: HTTPS only

---
*Last Updated: October 24, 2025*
*Version: 1.0*