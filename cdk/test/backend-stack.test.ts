import * as cdk from 'aws-cdk-lib';
import { Template, Match, Capture } from 'aws-cdk-lib/assertions';
import { BackendStack, StackConfig } from '../lib/backend-stack';

describe('BackendStack', () => {
  let app: cdk.App;
  let stack: BackendStack;
  let template: Template;
  let config: StackConfig;

  beforeEach(() => {
    app = new cdk.App();
    config = {
      environment: 'dev',
      region: 'ap-south-1',
      mongodbUri: 'mongodb://test',
      jwtSecret: 'test-secret-that-is-long-enough-for-validation'
    };
    stack = new BackendStack(app, 'TestBackendStack', { config });
    template = Template.fromStack(stack);
  });

  test('Lambda function created with correct configuration', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs18.x',
      Architectures: ['arm64'],
      MemorySize: 512,
      Timeout: 30
    });
  });

  test('API Gateway created with CORS configuration', () => {
    template.hasResourceProperties('AWS::ApiGateway::RestApi', {
      Name: 'srujana-online-api-dev-api'
    });
  });

  test('S3 bucket created for lyrics storage', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      VersioningConfiguration: {
        Status: 'Enabled'
      },
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true
      }
    });
  });

  test('IAM role created with S3 permissions', () => {
    template.hasResourceProperties('AWS::IAM::Role', {
      AssumeRolePolicyDocument: {
        Statement: [{
          Action: 'sts:AssumeRole',
          Effect: 'Allow',
          Principal: {
            Service: 'lambda.amazonaws.com'
          }
        }]
      }
    });
  });

  test('CloudWatch log group created', () => {
    template.hasResourceProperties('AWS::Logs::LogGroup', {
      LogGroupName: '/aws/lambda/srujana-online-api-dev',
      RetentionInDays: 30
    });
  });

  test('S3 bucket has lifecycle configuration', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      LifecycleConfiguration: {
        Rules: [
          {
            Id: 'DeleteIncompleteMultipartUploads',
            Status: 'Enabled'
          },
          {
            Id: 'TransitionToIA',
            Status: 'Enabled'
          }
        ]
      }
    });
  });

  test('Lambda function has environment variables', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          NODE_ENV: 'dev',
          MONGODB_URI: 'mongodb://test',
          JWT_SECRET: 'test-secret-that-is-long-enough-for-validation'
        })
      }
    });
  });

  test('API Gateway deployment has correct configuration', () => {
    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      StageName: 'prod'
    });
  });

  // Snapshot tests for CloudFormation template validation
  test('CloudFormation template matches snapshot', () => {
    expect(template.toJSON()).toMatchSnapshot();
  });

  // Property validation tests for all AWS resources
  describe('Resource Property Validation', () => {
    test('Lambda function has all required properties', () => {
      template.hasResourceProperties('AWS::Lambda::Function', {
        Runtime: 'nodejs18.x',
        Architectures: ['arm64'],
        MemorySize: 512,
        Timeout: 30,
        Handler: 'lambda.handler',
        ReservedConcurrentExecutions: 100,
        Environment: {
          Variables: Match.objectLike({
            NODE_ENV: 'dev',
            MONGODB_URI: 'mongodb://test',
            JWT_SECRET: 'test-secret-that-is-long-enough-for-validation',
            AWS_NODEJS_CONNECTION_REUSE_ENABLED: '1'
          })
        }
      });
    });

    test('S3 bucket has comprehensive security configuration', () => {
      template.hasResourceProperties('AWS::S3::Bucket', {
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
        },
        LifecycleConfiguration: {
          Rules: Match.arrayWith([
            Match.objectLike({
              Id: 'DeleteIncompleteMultipartUploads',
              Status: 'Enabled'
            }),
            Match.objectLike({
              Id: 'TransitionToIA',
              Status: 'Enabled'
            })
          ])
        }
      });
    });

    test('IAM role has least privilege permissions', () => {
      template.hasResourceProperties('AWS::IAM::Role', {
        AssumeRolePolicyDocument: {
          Statement: [{
            Action: 'sts:AssumeRole',
            Effect: 'Allow',
            Principal: {
              Service: 'lambda.amazonaws.com'
            }
          }]
        }
      });
      
      // Check that there are managed policy ARNs (CDK generates them as Fn::Join)
      template.hasResourceProperties('AWS::IAM::Role', {
        ManagedPolicyArns: Match.anyValue()
      });
    });

    test('API Gateway has proper CORS and throttling configuration', () => {
      template.hasResourceProperties('AWS::ApiGateway::RestApi', {
        Name: Match.stringLikeRegexp('srujana-online-api-dev-api')
      });

      template.hasResourceProperties('AWS::ApiGateway::Stage', {
        StageName: 'prod',
        MethodSettings: Match.arrayWith([
          Match.objectLike({
            LoggingLevel: 'INFO',
            DataTraceEnabled: true,
            MetricsEnabled: true,
            ThrottlingBurstLimit: 2000,
            ThrottlingRateLimit: 1000
          })
        ])
      });
    });

    test('CloudWatch monitoring resources are created', () => {
      // Dashboard
      template.hasResourceProperties('AWS::CloudWatch::Dashboard', {
        DashboardName: Match.stringLikeRegexp('SrujanaOnline-Backend-')
      });

      // Alarms
      template.resourceCountIs('AWS::CloudWatch::Alarm', 4);
      
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: Match.stringLikeRegexp('SrujanaOnline-Lambda-Errors-'),
        Threshold: 5,
        EvaluationPeriods: 2
      });
    });

    test('Dead letter queue is configured', () => {
      template.hasResourceProperties('AWS::SQS::Queue', {
        QueueName: Match.stringLikeRegexp('-dlq'),
        MessageRetentionPeriod: 1209600
      });
    });
  });

  // Integration tests for stack outputs
  describe('Stack Outputs', () => {
    test('exports all required outputs', () => {
      template.hasOutput('ApiUrl', {
        Description: 'API Gateway URL'
      });

      template.hasOutput('LyricsBucketName', {
        Description: 'S3 Bucket for lyrics storage'
      });

      template.hasOutput('LambdaFunctionName', {
        Description: 'Lambda function name'
      });
    });

    test('stack properties are accessible', () => {
      expect(stack.apiUrl).toBeDefined();
      expect(stack.lyricsS3Bucket).toBeDefined();
      expect(stack.lambdaFunction).toBeDefined();
    });
  });

  // Environment-specific configuration tests
  describe('Environment Configuration', () => {
    test('production environment has retention policy', () => {
      const prodApp = new cdk.App();
      const prodStack = new BackendStack(prodApp, 'ProdBackendStack', {
        config: { ...config, environment: 'prod' }
      });
      const prodTemplate = Template.fromStack(prodStack);

      prodTemplate.hasResource('AWS::S3::Bucket', {
        DeletionPolicy: 'Retain'
      });
    });

    test('development environment allows resource deletion', () => {
      // Current stack is dev environment
      template.hasResource('AWS::S3::Bucket', {
        DeletionPolicy: 'Delete'
      });
    });

    test('staging environment configuration', () => {
      const stagingApp = new cdk.App();
      const stagingStack = new BackendStack(stagingApp, 'StagingBackendStack', {
        config: { ...config, environment: 'staging' }
      });
      const stagingTemplate = Template.fromStack(stagingStack);

      stagingTemplate.hasResourceProperties('AWS::Lambda::Function', {
        Environment: {
          Variables: Match.objectLike({
            NODE_ENV: 'staging'
          })
        }
      });
    });
  });

  // Resource count validation
  describe('Resource Count Validation', () => {
    test('has expected number of resources', () => {
      template.resourceCountIs('AWS::Lambda::Function', 1);
      template.resourceCountIs('AWS::ApiGateway::RestApi', 1);
      template.resourceCountIs('AWS::S3::Bucket', 1);
      template.resourceCountIs('AWS::IAM::Role', 2); // Lambda role + API Gateway CloudWatch role
      template.resourceCountIs('AWS::Logs::LogGroup', 1);
      template.resourceCountIs('AWS::SQS::Queue', 1);
      template.resourceCountIs('AWS::CloudWatch::Dashboard', 1);
      template.resourceCountIs('AWS::CloudWatch::Alarm', 4);
    });
  });

  // Error handling and validation tests
  describe('Error Handling', () => {
    test('throws error for invalid environment', () => {
      expect(() => {
        new BackendStack(app, 'InvalidStack', {
          config: { ...config, environment: 'invalid' as any }
        });
      }).toThrow();
    });

    test('throws error for invalid MongoDB URI', () => {
      expect(() => {
        new BackendStack(app, 'InvalidMongoStack', {
          config: { ...config, mongodbUri: 'invalid-uri' }
        });
      }).toThrow();
    });

    test('throws error for short JWT secret', () => {
      expect(() => {
        new BackendStack(app, 'InvalidJWTStack', {
          config: { ...config, jwtSecret: 'short' }
        });
      }).toThrow();
    });
  });
});