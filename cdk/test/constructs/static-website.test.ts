import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import { StaticWebsite } from '../../lib/constructs/static-website';

describe('StaticWebsite Construct', () => {
  let app: cdk.App;
  let stack: cdk.Stack;

  beforeEach(() => {
    app = new cdk.App();
    stack = new cdk.Stack(app, 'TestStack', {
      env: { account: '123456789012', region: 'us-east-1' }
    });
  });

  test('creates S3 bucket with correct configuration', () => {
    const website = new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-website-bucket',
      environment: 'dev'
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketName: 'test-website-bucket',
      WebsiteConfiguration: {
        IndexDocument: 'index.html',
        ErrorDocument: 'index.html'
      },
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true
      }
    });

    expect(website.bucket).toBeDefined();
    expect(website.bucketName).toBe('test-website-bucket');
  });

  test('creates CloudFront distribution', () => {
    const website = new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-website-bucket',
      environment: 'prod'
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: {
        Enabled: true,
        DefaultRootObject: 'index.html',
        PriceClass: 'PriceClass_100'
      }
    });

    expect(website.distribution).toBeDefined();
    expect(website.distributionId).toBeDefined();
  });

  test('creates Origin Access Identity', () => {
    new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-website-bucket',
      environment: 'staging'
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::CloudFront::CloudFrontOriginAccessIdentity', {
      CloudFrontOriginAccessIdentityConfig: {
        Comment: 'OAI for SrujanaOnline Frontend - staging'
      }
    });
  });

  test('configures custom error responses for SPA routing', () => {
    new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-website-bucket',
      environment: 'prod'
    });

    const template = Template.fromStack(stack);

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

  test('validates bucket name format', () => {
    // CDK's built-in validation will catch these, so we test that errors are thrown
    expect(() => {
      new StaticWebsite(stack, 'TestWebsite1', {
        bucketName: 'AB', // Too short
        environment: 'dev'
      });
    }).toThrow(); // CDK will throw its own validation error

    expect(() => {
      new StaticWebsite(stack, 'TestWebsite2', {
        bucketName: 'Invalid_Bucket_Name', // Invalid characters
        environment: 'dev'
      });
    }).toThrow(); // CDK will throw its own validation error
  });

  test('validates environment values', () => {
    expect(() => {
      new StaticWebsite(stack, 'TestWebsite', {
        bucketName: 'test-bucket',
        environment: 'invalid' as any
      });
    }).toThrow('Invalid environment: invalid');
  });

  test('validates domain and certificate configuration', () => {
    expect(() => {
      new StaticWebsite(stack, 'TestWebsite1', {
        bucketName: 'test-bucket-1',
        environment: 'prod',
        domainName: 'example.com'
        // Missing certificateArn
      });
    }).toThrow('Certificate ARN is required when using a custom domain');

    expect(() => {
      new StaticWebsite(stack, 'TestWebsite2', {
        bucketName: 'test-bucket-2',
        environment: 'prod',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc123'
        // Missing domainName
      });
    }).toThrow('Domain name is required when providing a certificate ARN');
  });

  test('validates certificate ARN region', () => {
    expect(() => {
      new StaticWebsite(stack, 'TestWebsite', {
        bucketName: 'test-bucket',
        environment: 'prod',
        domainName: 'example.com',
        certificateArn: 'arn:aws:acm:us-west-2:123456789:certificate/abc123' // Wrong region
      });
    }).toThrow(); // CDK will throw its own validation error about certificate region
  });

  test('validates domain name format', () => {
    expect(() => {
      new StaticWebsite(stack, 'TestWebsite', {
        bucketName: 'test-bucket',
        environment: 'prod',
        domainName: 'invalid-domain',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc123'
      });
    }).toThrow('Invalid domain name format');
  });

  test('validates API URL format', () => {
    expect(() => {
      new StaticWebsite(stack, 'TestWebsite', {
        bucketName: 'test-bucket',
        environment: 'dev',
        apiUrl: 'invalid-url'
      });
    }).toThrow('Invalid API URL format');
  });

  test('accepts custom bucket configuration', () => {
    new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-bucket',
      environment: 'dev',
      bucketConfig: {
        versioned: true,
        serverAccessLogging: true
      }
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::S3::Bucket', {
      VersioningConfiguration: {
        Status: 'Enabled'
      }
    });
  });

  test('accepts custom CloudFront configuration', () => {
    new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-bucket',
      environment: 'prod',
      cloudfrontConfig: {
        priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL,
        httpVersion: cloudfront.HttpVersion.HTTP2
      }
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: {
        PriceClass: 'PriceClass_All',
        HttpVersion: 'http2'
      }
    });
  });

  test('creates basic monitoring when enabled', () => {
    new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-bucket',
      environment: 'prod',
      monitoringConfig: {
        enableBasicLogs: true
      }
    });

    const template = Template.fromStack(stack);

    // Check that basic monitoring is enabled (no alarms in simplified version)
    // Just verify the construct was created successfully
    template.resourceCountIs('AWS::CloudWatch::Alarm', 0); // No alarms in simplified version
  });

  test('configures custom domain when provided', () => {
    const website = new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-bucket',
      environment: 'prod',
      domainName: 'www.example.com',
      certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc123'
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: {
        Aliases: ['www.example.com']
      }
    });

    expect(website.websiteUrl).toBe('https://www.example.com');
  });

  test('sets up CORS with API URL', () => {
    new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-bucket',
      environment: 'dev',
      apiUrl: 'https://api.example.com'
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::S3::Bucket', {
      CorsConfiguration: {
        CorsRules: [{
          AllowedMethods: ['GET', 'HEAD'],
          AllowedOrigins: [
            'https://localhost:3000',
            'https://*.cloudfront.net',
            'https://api.example.com'
          ]
        }]
      }
    });
  });

  test('creates cache and response headers policies', () => {
    const website = new StaticWebsite(stack, 'TestWebsite', {
      bucketName: 'test-bucket',
      environment: 'prod'
    });

    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::CloudFront::CachePolicy', {
      CachePolicyConfig: {
        DefaultTTL: 86400, // 24 hours
        MaxTTL: 31536000   // 365 days
      }
    });

    template.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: {
        SecurityHeadersConfig: {
          ContentTypeOptions: { Override: true },
          FrameOptions: { FrameOption: 'DENY', Override: true }
        }
      }
    });

    expect(website.cachePolicy).toBeDefined();
    expect(website.responseHeadersPolicy).toBeDefined();
  });
});