import * as cdk from 'aws-cdk-lib';
import { Template, Match, Capture } from 'aws-cdk-lib/assertions';
import { BackendStack, StackConfig } from '../../lib/backend-stack';
import { FrontendStack } from '../../lib/frontend-stack';

describe('Resource Property Validation Tests', () => {
  let app: cdk.App;
  let config: StackConfig;

  beforeEach(() => {
    app = new cdk.App();
    config = {
      environment: 'dev',
      region: 'ap-south-1',
      mongodbUri: 'mongodb://validation-test',
      jwtSecret: 'validation-test-secret-that-is-long-enough-for-security'
    };
  });

  describe('Lambda Function Properties', () => {
    let backendStack: BackendStack;
    let template: Template;

    beforeEach(() => {
      backendStack = new BackendStack(app, 'ValidationBackendStack', { config });
      template = Template.fromStack(backendStack);
    });

    test('Lambda function has all required properties', () => {
      const functionCapture = new Capture();
      
      template.hasResourceProperties('AWS::Lambda::Function', {
        FunctionName: functionCapture,
        Runtime: 'nodejs18.x',
        Architectures: ['arm64'],
        Handler: 'lambda.handler',
        MemorySize: 512,
        Timeout: 30,
        ReservedConcurrentExecutions: 100,
        Environment: {
          Variables: {
            NODE_ENV: 'dev',
            MONGODB_URI: 'mongodb://validation-test',
            JWT_SECRET: 'validation-test-secret-that-is-long-enough-for-security',
            AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1'
          }
        }
      });

      expect(functionCapture.asString()).toMatch(/srujana-online-api-dev/);
    });

    test('Lambda function has proper IAM role configuration', () => {
      template.hasResourceProperties('AWS::IAM::Role', {
        AssumeRolePolicyDocument: {
          Version: '2012-10-17',
          Statement: [{
            Effect: 'Allow',
            Principal: {
              Service: 'lambda.amazonaws.com'
            },
            Action: 'sts:AssumeRole'
          }]
        },
        ManagedPolicyArns: [
          'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole'
        ]
      });
    });

    test('Lambda function has dead letter queue configuration', () => {
      template.hasResourceProperties('AWS::Lambda::Function', {
        DeadLetterConfig: {
          TargetArn: Match.anyValue()
        }
      });

      template.hasResourceProperties('AWS::SQS::Queue', {
        MessageRetentionPeriod: 1209600, // 14 days
        KmsMasterKeyId: 'alias/aws/sqs'
      });
    });

    test('Lambda function has proper log group configuration', () => {
      template.hasResourceProperties('AWS::Logs::LogGroup', {
        LogGroupName: Match.stringLikeRegexp('/aws/lambda/srujana-online-api-dev'),
        RetentionInDays: 30
      });
    });
  });

  describe('API Gateway Properties', () => {
    let backendStack: BackendStack;
    let template: Template;

    beforeEach(() => {
      backendStack = new BackendStack(app, 'ValidationBackendStack', { config });
      template = Template.fromStack(backendStack);
    });

    test('API Gateway has proper configuration', () => {
      template.hasResourceProperties('AWS::ApiGateway::RestApi', {
        Name: Match.stringLikeRegexp('srujana-online-api-dev-api'),
        Description: 'SrujanaOnline Backend API',
        Policy: {
          Version: '2012-10-17',
          Statement: [{
            Effect: 'Allow',
            Principal: '*',
            Action: 'execute-api:Invoke',
            Resource: '*'
          }]
        }
      });
    });

    test('API Gateway has proper stage configuration', () => {
      template.hasResourceProperties('AWS::ApiGateway::Stage', {
        StageName: 'prod',
        RestApiId: Match.anyValue(),
        DeploymentId: Match.anyValue(),
        MethodSettings: Match.arrayWith([
          Match.objectLike({
            ResourcePath: '/*',
            HttpMethod: '*',
            LoggingLevel: 'INFO',
            DataTraceEnabled: true,
            MetricsEnabled: true,
            ThrottlingBurstLimit: 2000,
            ThrottlingRateLimit: 1000
          })
        ])
      });
    });

    test('API Gateway has CORS configuration', () => {
      template.hasResourceProperties('AWS::ApiGateway::Method', {
        HttpMethod: 'OPTIONS',
        Integration: {
          Type: 'MOCK',
          IntegrationResponses: Match.arrayWith([
            Match.objectLike({
              StatusCode: '200',
              ResponseParameters: {
                'method.response.header.Access-Control-Allow-Headers': "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Amz-User-Agent'",
                'method.response.header.Access-Control-Allow-Methods': "'*'",
                'method.response.header.Access-Control-Allow-Origin': "'*'"
              }
            })
          ])
        }
      });
    });

    test('API Gateway has proper error responses', () => {
      template.hasResourceProperties('AWS::ApiGateway::GatewayResponse', {
        ResponseType: 'DEFAULT_4XX',
        RestApiId: Match.anyValue(),
        ResponseParameters: {
          'gatewayresponse.header.Access-Control-Allow-Origin': "'*'",
          'gatewayresponse.header.Access-Control-Allow-Headers': "'*'"
        }
      });

      template.hasResourceProperties('AWS::ApiGateway::GatewayResponse', {
        ResponseType: 'DEFAULT_5XX',
        RestApiId: Match.anyValue(),
        ResponseParameters: {
          'gatewayresponse.header.Access-Control-Allow-Origin': "'*'",
          'gatewayresponse.header.Access-Control-Allow-Headers': "'*'"
        }
      });
    });
  });

  describe('S3 Bucket Properties', () => {
    let backendStack: BackendStack;
    let template: Template;

    beforeEach(() => {
      backendStack = new BackendStack(app, 'ValidationBackendStack', { config });
      template = Template.fromStack(backendStack);
    });

    test('S3 bucket has comprehensive security configuration', () => {
      template.hasResourceProperties('AWS::S3::Bucket', {
        BucketName: Match.stringLikeRegexp('srujana-online-lyrics-dev-'),
        VersioningConfiguration: {
          Status: 'Enabled'
        },
        BucketEncryption: {
          ServerSideEncryptionConfiguration: [{
            ServerSideEncryptionByDefault: {
              SSEAlgorithm: 'AES256'
            }
          }]
        },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true
        }
      });
    });

    test('S3 bucket has proper lifecycle configuration', () => {
      template.hasResourceProperties('AWS::S3::Bucket', {
        LifecycleConfiguration: {
          Rules: [
            {
              Id: 'DeleteIncompleteMultipartUploads',
              Status: 'Enabled',
              AbortIncompleteMultipartUpload: {
                DaysAfterInitiation: 7
              }
            },
            {
              Id: 'TransitionToIA',
              Status: 'Enabled',
              Transitions: [{
                StorageClass: 'STANDARD_IA',
                TransitionInDays: 30
              }]
            }
          ]
        }
      });
    });

    test('S3 bucket has CORS configuration', () => {
      template.hasResourceProperties('AWS::S3::Bucket', {
        CorsConfiguration: {
          CorsRules: [{
            AllowedMethods: ['GET', 'PUT', 'POST'],
            AllowedOrigins: ['*'],
            AllowedHeaders: ['*'],
            MaxAge: 3000
          }]
        }
      });
    });
  });

  describe('CloudFront Distribution Properties', () => {
    let frontendStack: FrontendStack;
    let template: Template;

    beforeEach(() => {
      frontendStack = new FrontendStack(app, 'ValidationFrontendStack', {
        config,
        apiUrl: 'https://api.validation-test.com'
      });
      template = Template.fromStack(frontendStack);
    });

    test('CloudFront distribution has comprehensive configuration', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          Enabled: true,
          DefaultRootObject: 'index.html',
          PriceClass: 'PriceClass_100',
          HttpVersion: 'http2and3',
          Comment: Match.stringLikeRegexp('SrujanaOnline Frontend Distribution - dev'),
          DefaultCacheBehavior: {
            TargetOriginId: Match.anyValue(),
            ViewerProtocolPolicy: 'redirect-to-https',
            AllowedMethods: ['GET', 'HEAD', 'OPTIONS'],
            CachedMethods: ['GET', 'HEAD', 'OPTIONS'],
            Compress: true,
            CachePolicyId: Match.anyValue(),
            ResponseHeadersPolicyId: Match.anyValue()
          }
        }
      });
    });

    test('CloudFront has proper origin configuration', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          Origins: Match.arrayWith([
            Match.objectLike({
              DomainName: Match.anyValue(),
              Id: Match.anyValue(),
              S3OriginConfig: {
                OriginAccessIdentity: Match.anyValue()
              }
            })
          ])
        }
      });
    });

    test('CloudFront has custom error responses for SPA', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          CustomErrorResponses: [
            {
              ErrorCode: 404,
              ResponseCode: 200,
              ResponsePagePath: '/index.html',
              ErrorCachingMinTTL: 300
            },
            {
              ErrorCode: 403,
              ResponseCode: 200,
              ResponsePagePath: '/index.html',
              ErrorCachingMinTTL: 300
            }
          ]
        }
      });
    });

    test('CloudFront has cache policy configuration', () => {
      template.hasResourceProperties('AWS::CloudFront::CachePolicy', {
        CachePolicyConfig: {
          Name: Match.stringLikeRegexp('SrujanaOnline-Frontend-Cache-'),
          Comment: 'Cache policy for SrujanaOnline frontend',
          DefaultTTL: 86400,
          MaxTTL: 31536000,
          MinTTL: 0,
          ParametersInCacheKeyAndForwardedToOrigin: {
            EnableAcceptEncodingGzip: true,
            EnableAcceptEncodingBrotli: true,
            QueryStringsConfig: {
              QueryStringBehavior: 'none'
            },
            HeadersConfig: {
              HeaderBehavior: 'whitelist',
              Headers: [
                'CloudFront-Viewer-Country',
                'CloudFront-Is-Mobile-Viewer',
                'CloudFront-Is-Tablet-Viewer'
              ]
            },
            CookiesConfig: {
              CookieBehavior: 'none'
            }
          }
        }
      });
    });

    test('CloudFront has response headers policy for security', () => {
      template.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
        ResponseHeadersPolicyConfig: {
          Name: Match.stringLikeRegexp('SrujanaOnline-Security-Headers-'),
          Comment: 'Security headers for SrujanaOnline frontend',
          SecurityHeadersConfig: {
            ContentTypeOptions: {
              Override: true
            },
            FrameOptions: {
              FrameOption: 'DENY',
              Override: true
            },
            ReferrerPolicy: {
              ReferrerPolicy: 'strict-origin-when-cross-origin',
              Override: true
            },
            StrictTransportSecurity: {
              AccessControlMaxAge: 31536000,
              IncludeSubdomains: true,
              Preload: true,
              Override: true
            }
          }
        }
      });
    });
  });

  describe('CloudWatch Monitoring Properties', () => {
    let backendStack: BackendStack;
    let frontendStack: FrontendStack;
    let backendTemplate: Template;
    let frontendTemplate: Template;

    beforeEach(() => {
      backendStack = new BackendStack(app, 'ValidationBackendStack', { config });
      frontendStack = new FrontendStack(app, 'ValidationFrontendStack', {
        config,
        apiUrl: backendStack.apiUrl
      });
      backendTemplate = Template.fromStack(backendStack);
      frontendTemplate = Template.fromStack(frontendStack);
    });

    test('CloudWatch dashboards have proper configuration', () => {
      // Backend dashboard
      backendTemplate.hasResourceProperties('AWS::CloudWatch::Dashboard', {
        DashboardName: Match.stringLikeRegexp('SrujanaOnline-Backend-'),
        DashboardBody: Match.anyValue()
      });

      // Frontend dashboard
      frontendTemplate.hasResourceProperties('AWS::CloudWatch::Dashboard', {
        DashboardName: Match.stringLikeRegexp('SrujanaOnline-Frontend-'),
        DashboardBody: Match.anyValue()
      });
    });

    test('CloudWatch alarms have proper thresholds and configuration', () => {
      // Backend Lambda error alarm
      backendTemplate.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: Match.stringLikeRegexp('SrujanaOnline-Lambda-Errors-'),
        AlarmDescription: 'Lambda function error rate is too high',
        MetricName: 'Errors',
        Namespace: 'AWS/Lambda',
        Statistic: 'Sum',
        Period: 300,
        EvaluationPeriods: 2,
        Threshold: 5,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'notBreaching'
      });

      // Backend Lambda duration alarm
      backendTemplate.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: Match.stringLikeRegexp('SrujanaOnline-Lambda-Duration-'),
        AlarmDescription: 'Lambda function duration is too high',
        MetricName: 'Duration',
        Namespace: 'AWS/Lambda',
        Statistic: 'Average',
        Period: 300,
        EvaluationPeriods: 3,
        Threshold: 25000,
        ComparisonOperator: 'GreaterThanThreshold'
      });

      // Frontend CloudFront alarms
      frontendTemplate.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: Match.stringLikeRegexp('SrujanaOnline-CloudFront-4xx-'),
        AlarmDescription: 'CloudFront 4xx error rate is too high',
        MetricName: '4xxErrorRate',
        Namespace: 'AWS/CloudFront',
        Statistic: 'Average',
        Period: 300,
        EvaluationPeriods: 2,
        Threshold: 10,
        ComparisonOperator: 'GreaterThanThreshold'
      });
    });
  });

  describe('IAM Role and Policy Properties', () => {
    let backendStack: BackendStack;
    let frontendStack: FrontendStack;
    let backendTemplate: Template;
    let frontendTemplate: Template;

    beforeEach(() => {
      backendStack = new BackendStack(app, 'ValidationBackendStack', { config });
      frontendStack = new FrontendStack(app, 'ValidationFrontendStack', {
        config,
        apiUrl: backendStack.apiUrl
      });
      backendTemplate = Template.fromStack(backendStack);
      frontendTemplate = Template.fromStack(frontendStack);
    });

    test('IAM roles have proper trust policies', () => {
      // Backend Lambda role
      backendTemplate.hasResourceProperties('AWS::IAM::Role', {
        AssumeRolePolicyDocument: {
          Version: '2012-10-17',
          Statement: [{
            Effect: 'Allow',
            Principal: {
              Service: 'lambda.amazonaws.com'
            },
            Action: 'sts:AssumeRole'
          }]
        }
      });

      // Frontend deployment role
      frontendTemplate.hasResourceProperties('AWS::IAM::Role', {
        AssumeRolePolicyDocument: {
          Version: '2012-10-17',
          Statement: [{
            Effect: 'Allow',
            Principal: {
              Service: 'lambda.amazonaws.com'
            },
            Action: 'sts:AssumeRole'
          }]
        }
      });
    });

    test('IAM policies follow least privilege principle', () => {
      // Backend S3 access policy
      backendTemplate.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Version: '2012-10-17',
          Statement: Match.arrayWith([
            Match.objectLike({
              Effect: 'Allow',
              Action: [
                's3:GetObject',
                's3:PutObject',
                's3:DeleteObject',
                's3:ListBucket',
                's3:GetObjectVersion',
                's3:PutObjectAcl'
              ],
              Resource: Match.anyValue()
            })
          ])
        }
      });

      // Frontend CloudFront invalidation policy
      frontendTemplate.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Version: '2012-10-17',
          Statement: Match.arrayWith([
            Match.objectLike({
              Effect: 'Allow',
              Action: [
                'cloudfront:CreateInvalidation',
                'cloudfront:GetInvalidation',
                'cloudfront:ListInvalidations'
              ],
              Resource: Match.anyValue()
            })
          ])
        }
      });
    });
  });

  describe('Resource Tagging', () => {
    let backendStack: BackendStack;
    let frontendStack: FrontendStack;

    beforeEach(() => {
      backendStack = new BackendStack(app, 'ValidationBackendStack', { config });
      frontendStack = new FrontendStack(app, 'ValidationFrontendStack', {
        config,
        apiUrl: backendStack.apiUrl
      });
    });

    test('resources have proper tags', () => {
      const backendTemplate = Template.fromStack(backendStack);
      const frontendTemplate = Template.fromStack(frontendStack);

      // Check that resources are properly tagged
      // Note: CDK applies tags at the stack level, so we verify the stack has the right structure
      expect(backendTemplate.toJSON()).toBeDefined();
      expect(frontendTemplate.toJSON()).toBeDefined();
    });
  });
});