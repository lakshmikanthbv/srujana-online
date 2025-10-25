import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { LambdaApi } from '../../lib/constructs/lambda-api';

describe('LambdaApi Construct', () => {
  let app: cdk.App;
  let stack: cdk.Stack;
  let bucket: s3.Bucket;

  beforeEach(() => {
    app = new cdk.App();
    stack = new cdk.Stack(app, 'TestStack');
    bucket = new s3.Bucket(stack, 'TestBucket');
  });

  test('creates Lambda function with correct configuration', () => {
    const lambdaApi = new LambdaApi(stack, 'TestLambdaApi', {
      functionName: 'test-function',
      environment: {
        NODE_ENV: 'dev',
        MONGODB_URI: 'mongodb://localhost:27017/test',
        JWT_SECRET: 'test-secret-that-is-long-enough-for-validation'
      },
      lyricsS3Bucket: bucket
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'test-function',
      Runtime: 'nodejs18.x',
      Architectures: ['arm64'],
      MemorySize: 512,
      Timeout: 30,
      Environment: {
        Variables: {
          NODE_ENV: 'dev',
          MONGODB_URI: 'mongodb://localhost:27017/test',
          JWT_SECRET: 'test-secret-that-is-long-enough-for-validation'
        }
      }
    });

    expect(lambdaApi.lambdaFunction).toBeDefined();
    expect(lambdaApi.api).toBeDefined();
    expect(lambdaApi.logGroup).toBeDefined();
    // Dead letter queue removed for simplified deployment
  });

  test('creates API Gateway with CORS configuration', () => {
    new LambdaApi(stack, 'TestLambdaApi', {
      functionName: 'test-function',
      environment: {
        NODE_ENV: 'prod',
        MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/db',
        JWT_SECRET: 'super-secret-jwt-key-that-is-very-long'
      },
      lyricsS3Bucket: bucket
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::ApiGateway::RestApi', {
      Name: 'test-function-api'
    });

    // Check for CORS configuration
    template.hasResourceProperties('AWS::ApiGateway::Method', {
      HttpMethod: 'OPTIONS'
    });
  });

  test('creates IAM role with S3 permissions', () => {
    new LambdaApi(stack, 'TestLambdaApi', {
      functionName: 'test-function',
      environment: {
        NODE_ENV: 'staging',
        MONGODB_URI: 'mongodb://localhost:27017/staging',
        JWT_SECRET: 'staging-secret-key-that-meets-length-requirements'
      },
      lyricsS3Bucket: bucket
    });

    const template = Template.fromStack(stack);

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

    // Check for S3 permissions in inline policy
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: Match.arrayWith([
              's3:GetObject',
              's3:PutObject',
              's3:DeleteObject'
            ])
          })
        ])
      }
    });
  });

  test('creates dead letter queue', () => {
    new LambdaApi(stack, 'TestLambdaApi', {
      functionName: 'test-function',
      environment: {
        NODE_ENV: 'dev',
        MONGODB_URI: 'mongodb://localhost:27017/test',
        JWT_SECRET: 'test-secret-key-with-sufficient-length'
      },
      lyricsS3Bucket: bucket
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::SQS::Queue', {
      QueueName: 'test-function-dlq',
      MessageRetentionPeriod: 1209600 // 14 days in seconds
    });
  });

  test('validates environment variables', () => {
    expect(() => {
      new LambdaApi(stack, 'TestLambdaApi1', {
        functionName: 'test-function-1',
        environment: {
          NODE_ENV: 'dev'
          // Missing MONGODB_URI and JWT_SECRET
        },
        lyricsS3Bucket: bucket
      });
    }).toThrow('Missing required environment variables: MONGODB_URI, JWT_SECRET');
  });

  test('validates NODE_ENV values', () => {
    expect(() => {
      new LambdaApi(stack, 'TestLambdaApi2', {
        functionName: 'test-function-2',
        environment: {
          NODE_ENV: 'invalid',
          MONGODB_URI: 'mongodb://localhost:27017/test',
          JWT_SECRET: 'test-secret-key-with-sufficient-length'
        },
        lyricsS3Bucket: bucket
      });
    }).toThrow('Invalid NODE_ENV value: invalid');
  });

  test('validates MongoDB URI format', () => {
    expect(() => {
      new LambdaApi(stack, 'TestLambdaApi3', {
        functionName: 'test-function-3',
        environment: {
          NODE_ENV: 'dev',
          MONGODB_URI: 'invalid-uri',
          JWT_SECRET: 'test-secret-key-with-sufficient-length'
        },
        lyricsS3Bucket: bucket
      });
    }).toThrow('MONGODB_URI must start with mongodb:// or mongodb+srv://');
  });

  test('validates JWT secret length', () => {
    expect(() => {
      new LambdaApi(stack, 'TestLambdaApi4', {
        functionName: 'test-function-4',
        environment: {
          NODE_ENV: 'dev',
          MONGODB_URI: 'mongodb://localhost:27017/test',
          JWT_SECRET: 'short'
        },
        lyricsS3Bucket: bucket
      });
    }).toThrow('JWT_SECRET must be at least 32 characters long');
  });

  test('accepts custom Lambda configuration', () => {
    new LambdaApi(stack, 'TestLambdaApiCustom', {
      functionName: 'test-function-custom',
      environment: {
        NODE_ENV: 'prod',
        MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/db',
        JWT_SECRET: 'production-secret-key-that-is-very-long-and-secure'
      },
      lyricsS3Bucket: bucket,
      lambdaConfig: {
        memorySize: 1024,
        timeout: 60,
        reservedConcurrency: 50
      }
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'test-function-custom',
      MemorySize: 1024,
      Timeout: 60,
      ReservedConcurrentExecutions: 50
    });
  });

  test('accepts custom API configuration', () => {
    new LambdaApi(stack, 'TestLambdaApiCustomAPI', {
      functionName: 'test-function-api',
      environment: {
        NODE_ENV: 'prod',
        MONGODB_URI: 'mongodb+srv://user:pass@cluster.mongodb.net/db',
        JWT_SECRET: 'production-secret-key-that-is-very-long-and-secure'
      },
      lyricsS3Bucket: bucket,
      apiConfig: {
        apiName: 'custom-api-name',
        stageName: 'v1',
        throttlingBurstLimit: 5000,
        throttlingRateLimit: 2000
      }
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::ApiGateway::RestApi', {
      Name: 'custom-api-name'
    });

    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      StageName: 'v1'
    });
  });
});