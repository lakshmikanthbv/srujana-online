# CDK Constructs Documentation

This directory contains reusable CDK constructs for the SrujanaOnline application infrastructure.

## Overview

The constructs in this directory provide high-level, reusable components that encapsulate AWS infrastructure patterns with best practices, security configurations, and comprehensive error handling.

## Available Constructs

### 1. LambdaApi Construct

**File**: `lambda-api.ts`

A construct that creates a Lambda function with API Gateway integration, providing a complete serverless API solution.

#### Features

- **Lambda Function**: Configurable memory, timeout, and concurrency settings
- **API Gateway**: REST API with CORS, throttling, and custom error responses
- **Security**: IAM roles with least privilege access principles
- **Monitoring**: CloudWatch logging and optional alarms
- **Error Handling**: Dead letter queue for failed invocations
- **Validation**: Comprehensive input validation for environment variables

#### Usage Example

```typescript
import { LambdaApi } from './constructs/lambda-api';

const api = new LambdaApi(this, 'MyApi', {
  functionName: 'my-api-function',
  environment: {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/db',
    JWT_SECRET: 'your-super-secret-jwt-key-that-is-at-least-32-chars'
  },
  lyricsS3Bucket: myS3Bucket,
  lambdaConfig: {
    memorySize: 1024,
    timeout: 60,
    reservedConcurrency: 50
  },
  apiConfig: {
    apiName: 'custom-api-name',
    stageName: 'v1',
    throttlingBurstLimit: 5000,
    throttlingRateLimit: 2000
  }
});

// Access the created resources
console.log('API URL:', api.api.url);
console.log('Lambda Function ARN:', api.lambdaFunction.functionArn);
```

#### Configuration Options

##### LambdaApiProps

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `functionName` | string | Yes | Name of the Lambda function |
| `environment` | Record<string, string> | Yes | Environment variables (must include NODE_ENV, MONGODB_URI, JWT_SECRET) |
| `lyricsS3Bucket` | s3.Bucket | Yes | S3 bucket for lyrics storage |
| `lambdaConfig` | LambdaConfig | No | Optional Lambda configuration |
| `apiConfig` | ApiConfig | No | Optional API Gateway configuration |

##### LambdaConfig

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `memorySize` | number | 512 | Memory size in MB |
| `timeout` | number | 30 | Timeout in seconds |
| `reservedConcurrency` | number | 100 | Reserved concurrent executions |
| `logRetention` | RetentionDays | ONE_MONTH | Log retention period |

##### ApiConfig

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `apiName` | string | `${functionName}-api` | API Gateway name |
| `stageName` | string | 'prod' | Stage name |
| `loggingEnabled` | boolean | true | Enable request/response logging |
| `tracingEnabled` | boolean | false | Enable X-Ray tracing |
| `throttlingBurstLimit` | number | 2000 | Throttling burst limit |
| `throttlingRateLimit` | number | 1000 | Throttling rate limit |

#### Public Properties

| Property | Type | Description |
|----------|------|-------------|
| `lambdaFunction` | lambda.Function | The Lambda function instance |
| `api` | apigateway.RestApi | The API Gateway REST API instance |
| `logGroup` | logs.LogGroup | CloudWatch log group for the Lambda function |
| `deadLetterQueue` | sqs.Queue | Dead letter queue for failed invocations |
| `lambdaRole` | iam.Role | IAM role used by the Lambda function |

#### Public Methods

##### `addResource(path: string, methods: string[]): apigateway.Resource`
Adds a custom resource to the API Gateway.

##### `grantS3Access(bucket: s3.Bucket, actions: string[]): void`
Grants the Lambda function permission to access an S3 bucket.

##### `createAlarms(alarmConfig?: AlarmConfig): cloudwatch.Alarm[]`
Creates CloudWatch alarms for monitoring the Lambda function and API.

##### `getApiUrl(stage?: string): string`
Gets the API Gateway URL for the specified stage.

##### `addEnvironmentVariables(variables: Record<string, string>): void`
Adds environment variables to the Lambda function.

#### Validation Rules

The construct validates the following:

1. **Required Environment Variables**: NODE_ENV, MONGODB_URI, JWT_SECRET must be provided
2. **NODE_ENV Values**: Must be one of 'dev', 'staging', 'prod'
3. **MongoDB URI Format**: Must start with 'mongodb://' or 'mongodb+srv://'
4. **JWT Secret Length**: Must be at least 32 characters for security

### 2. StaticWebsite Construct

**File**: `static-website.ts`

A construct that creates a static website hosting solution using S3 and CloudFront with comprehensive security and performance optimizations.

#### Features

- **S3 Bucket**: Static file storage with security best practices
- **CloudFront Distribution**: Global content delivery with caching
- **Security**: Origin Access Identity, security headers, CORS configuration
- **SPA Support**: Custom error responses for single-page applications
- **Custom Domains**: SSL certificate and Route53 integration
- **Monitoring**: CloudWatch alarms and optional dashboards
- **Cache Management**: Invalidation capabilities and lifecycle policies

#### Usage Example

```typescript
import { StaticWebsite } from './constructs/static-website';

const website = new StaticWebsite(this, 'MyWebsite', {
  bucketName: 'my-website-bucket-unique-name',
  environment: 'prod',
  domainName: 'www.example.com',
  certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc123',
  apiUrl: 'https://api.example.com',
  bucketConfig: {
    versioned: true,
    serverAccessLogging: true
  },
  cloudfrontConfig: {
    priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL,
    httpVersion: cloudfront.HttpVersion.HTTP2_AND_3
  },
  monitoringConfig: {
    enableAlarms: true,
    errorRateThreshold: 5
  }
});

// Access the created resources
console.log('Website URL:', website.websiteUrl);
console.log('Distribution ID:', website.distributionId);
```

#### Configuration Options

##### StaticWebsiteProps

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `bucketName` | string | Yes | S3 bucket name (must be globally unique) |
| `environment` | 'dev' \| 'staging' \| 'prod' | Yes | Deployment environment |
| `domainName` | string | No | Custom domain name |
| `certificateArn` | string | No | SSL certificate ARN (required with domainName) |
| `apiUrl` | string | No | Backend API URL for CORS configuration |
| `bucketConfig` | BucketConfig | No | Optional S3 bucket configuration |
| `cloudfrontConfig` | CloudFrontConfig | No | Optional CloudFront configuration |
| `monitoringConfig` | MonitoringConfig | No | Optional monitoring configuration |

##### BucketConfig

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `versioned` | boolean | true (prod), false (dev/staging) | Enable S3 versioning |
| `serverAccessLogging` | boolean | false | Enable server access logging |
| `lifecycleRules` | LifecycleRule[] | Default rules | Custom lifecycle rules |

##### CloudFrontConfig

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `priceClass` | PriceClass | PRICE_CLASS_100 | Price class for distribution |
| `httpVersion` | HttpVersion | HTTP2_AND_3 | HTTP version support |
| `additionalBehaviors` | Record<string, BehaviorOptions> | {} | Custom cache behaviors |
| `errorResponses` | ErrorResponse[] | SPA defaults | Custom error responses |

##### MonitoringConfig

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `enableAlarms` | boolean | true | Enable CloudWatch alarms |
| `errorRateThreshold` | number | 5 | Error rate threshold for alarms (%) |

#### Public Properties

| Property | Type | Description |
|----------|------|-------------|
| `bucket` | s3.Bucket | S3 bucket hosting the static website files |
| `distribution` | cloudfront.Distribution | CloudFront distribution for content delivery |
| `websiteUrl` | string | Website URL (custom domain or CloudFront domain) |
| `distributionId` | string | CloudFront distribution ID for cache invalidation |
| `bucketName` | string | S3 bucket name |
| `originAccessIdentity` | cloudfront.OriginAccessIdentity | OAI for secure CloudFront access |
| `cachePolicy` | cloudfront.CachePolicy | Cache policy for the distribution |
| `responseHeadersPolicy` | cloudfront.ResponseHeadersPolicy | Response headers policy for security |

#### Public Methods

##### `createInvalidation(paths: string[]): cr.AwsCustomResource`
Creates a cache invalidation for deployment.

##### `grantInvalidate(grantee: iam.IGrantable): iam.Grant`
Grants permissions to invalidate the CloudFront distribution.

##### `createDeploymentUser(userName: string): iam.User`
Creates a deployment user with upload and invalidation permissions.

##### `createMonitoringDashboard(dashboardName?: string): cloudwatch.Dashboard`
Creates a CloudWatch dashboard for monitoring the static website.

##### `getDistributionDomainName(): string`
Gets the CloudFront distribution domain name.

##### `getWebsiteUrl(): string`
Gets the effective website URL.

#### Validation Rules

The construct validates the following:

1. **Bucket Name**: Must be 3-63 characters, lowercase letters, numbers, dots, and hyphens only
2. **Environment**: Must be one of 'dev', 'staging', 'prod'
3. **Domain Configuration**: Certificate ARN required when using custom domain
4. **Certificate Region**: Must be in us-east-1 region for CloudFront
5. **Domain Format**: Must be a valid domain name format
6. **API URL**: Must be a valid URL format if provided

## Best Practices

### Security

1. **Least Privilege**: All IAM roles follow least privilege principles
2. **Encryption**: S3 buckets use server-side encryption
3. **Access Control**: CloudFront uses Origin Access Identity for secure S3 access
4. **Security Headers**: Comprehensive security headers via response headers policy
5. **CORS Configuration**: Properly configured CORS for secure cross-origin requests

### Performance

1. **Caching**: Optimized cache policies for different content types
2. **Compression**: Enabled compression for better performance
3. **HTTP/2 and HTTP/3**: Modern protocol support
4. **ARM64 Architecture**: Lambda functions use ARM64 for better price/performance

### Monitoring

1. **CloudWatch Logs**: Comprehensive logging for debugging
2. **Metrics**: Built-in metrics for monitoring performance
3. **Alarms**: Configurable alarms for proactive monitoring
4. **Dead Letter Queues**: Error handling for failed Lambda invocations

### Cost Optimization

1. **Reserved Concurrency**: Prevents runaway Lambda costs
2. **Lifecycle Policies**: Automatic cleanup of old S3 versions
3. **Price Classes**: Configurable CloudFront price classes
4. **Log Retention**: Configurable log retention periods

## Error Handling

Both constructs implement comprehensive error handling:

1. **Input Validation**: Validates all configuration parameters
2. **Resource Dependencies**: Proper dependency management
3. **Rollback Support**: CDK's built-in rollback capabilities
4. **Error Reporting**: Clear error messages with context
5. **Graceful Degradation**: Fallback configurations where appropriate

## Testing

The constructs include comprehensive test suites:

1. **Unit Tests**: Test individual construct functionality
2. **Integration Tests**: Test construct integration with stacks
3. **Validation Tests**: Test input validation and error handling
4. **Configuration Tests**: Test various configuration options
5. **Resource Tests**: Verify correct AWS resource creation

## Migration Guide

When migrating from CloudFormation to these CDK constructs:

1. **Backup**: Always backup existing resources
2. **Gradual Migration**: Migrate one component at a time
3. **Testing**: Test thoroughly in non-production environments
4. **Monitoring**: Monitor resource changes during migration
5. **Documentation**: Update deployment documentation

## Support

For issues or questions about these constructs:

1. Check the validation error messages for configuration issues
2. Review the CloudWatch logs for runtime issues
3. Use CDK diff to preview changes before deployment
4. Refer to AWS CDK documentation for advanced configurations
5. Check the test files for usage examples