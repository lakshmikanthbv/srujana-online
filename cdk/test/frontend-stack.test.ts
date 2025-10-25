import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { StackConfig } from '../lib/backend-stack';
import { FrontendStack } from '../lib/frontend-stack';

describe('FrontendStack', () => {
  let app: cdk.App;
  let stack: FrontendStack;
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
    stack = new FrontendStack(app, 'TestFrontendStack', {
      config,
      apiUrl: 'https://api.example.com'
    });
    template = Template.fromStack(stack);
  });

  test('S3 bucket created for static website hosting', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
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
  });

  test('CloudFront distribution created', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: {
        Enabled: true,
        DefaultRootObject: 'index.html',
        PriceClass: 'PriceClass_100'
      }
    });
  });

  test('Origin Access Identity created', () => {
    template.hasResourceProperties('AWS::CloudFront::CloudFrontOriginAccessIdentity', {
      CloudFrontOriginAccessIdentityConfig: {
        Comment: 'OAI for SrujanaOnline Frontend - dev'
      }
    });
  });

  test('Custom error responses configured for SPA routing', () => {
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

  // Snapshot tests for CloudFormation template validation
  test('CloudFormation template matches snapshot', () => {
    expect(template.toJSON()).toMatchSnapshot();
  });

  // Property validation tests for all AWS resources
  describe('Resource Property Validation', () => {
    test('S3 bucket has comprehensive configuration', () => {
      template.hasResourceProperties('AWS::S3::Bucket', {
        WebsiteConfiguration: {
          IndexDocument: 'index.html',
          ErrorDocument: 'index.html'
        },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true
        },
        BucketEncryption: {
          ServerSideEncryptionConfiguration: [{
            ServerSideEncryptionByDefault: {
              SSEAlgorithm: 'AES256'
            }
          }]
        },
        CorsConfiguration: {
          CorsRules: Match.arrayWith([
            Match.objectLike({
              AllowedMethods: ['GET', 'HEAD'],
              AllowedOrigins: Match.arrayWith([
                'https://localhost:3000',
                'https://*.cloudfront.net',
                'https://api.example.com'
              ])
            })
          ])
        }
      });
    });

    test('CloudFront distribution has security and performance configuration', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          Enabled: true,
          DefaultRootObject: 'index.html',
          PriceClass: 'PriceClass_100',
          HttpVersion: 'http2and3',
          ViewerProtocolPolicy: 'redirect-to-https',
          Compress: true,
          CustomErrorResponses: Match.arrayWith([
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
          ])
        }
      });
    });

    test('CloudFront has cache and response headers policies', () => {
      template.hasResourceProperties('AWS::CloudFront::CachePolicy', {
        CachePolicyConfig: {
          DefaultTTL: 86400,
          MaxTTL: 31536000,
          MinTTL: 0
        }
      });

      template.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
        ResponseHeadersPolicyConfig: {
          SecurityHeadersConfig: {
            ContentTypeOptions: { Override: true },
            FrameOptions: { FrameOption: 'DENY', Override: true },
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

    test('IAM deployment role has correct permissions', () => {
      template.hasResourceProperties('AWS::IAM::Role', {
        RoleName: Match.stringLikeRegexp('SrujanaOnline-Deployment-'),
        AssumeRolePolicyDocument: {
          Statement: [{
            Effect: 'Allow',
            Principal: {
              Service: 'lambda.amazonaws.com'
            },
            Action: 'sts:AssumeRole'
          }]
        }
      });

      template.hasResourceProperties('AWS::IAM::Policy', {
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Effect: 'Allow',
              Action: [
                'cloudfront:CreateInvalidation',
                'cloudfront:GetInvalidation',
                'cloudfront:ListInvalidations'
              ]
            })
          ])
        }
      });
    });

    test('CloudWatch monitoring is configured', () => {
      template.hasResourceProperties('AWS::CloudWatch::Dashboard', {
        DashboardName: Match.stringLikeRegexp('SrujanaOnline-Frontend-')
      });

      template.resourceCountIs('AWS::CloudWatch::Alarm', 2);
      
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: Match.stringLikeRegexp('SrujanaOnline-CloudFront-4xx-'),
        Threshold: 10
      });

      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        AlarmName: Match.stringLikeRegexp('SrujanaOnline-CloudFront-5xx-'),
        Threshold: 5
      });
    });
  });

  // Integration tests for stack outputs
  describe('Stack Outputs', () => {
    test('exports all required outputs', () => {
      template.hasOutput('WebsiteUrl', {
        Description: 'CloudFront Distribution URL'
      });

      template.hasOutput('DistributionId', {
        Description: 'CloudFront Distribution ID for cache invalidation'
      });

      template.hasOutput('ApiUrl', {
        Description: 'Backend API URL for frontend configuration'
      });

      template.hasOutput('S3BucketName', {
        Description: 'S3 Bucket for frontend hosting'
      });

      template.hasOutput('CustomDomainUrl', {
        Description: 'Custom domain URL (if configured)'
      });

      template.hasOutput('DeploymentRoleArn', {
        Description: 'IAM Role ARN for deployment scripts'
      });
    });

    test('stack properties are accessible', () => {
      expect(stack.websiteUrl).toBeDefined();
      expect(stack.amplifyApp).toBeDefined();
      expect(stack.prodBranch).toBeDefined();
    });
  });

  // Custom domain configuration tests
  describe('Custom Domain Configuration', () => {
    test('works without custom domain', () => {
      // Current stack has no custom domain - should use Amplify default domain
      expect(stack.websiteUrl).toMatch(/^https:\/\/main\./);
    });

    test('configures custom domain when provided', () => {
      const customDomainStack = new FrontendStack(app, 'CustomDomainStack', {
        config: {
          ...config,
          domainName: 'www.example.com',
          certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc123'
        },
        apiUrl: 'https://api.example.com'
      });

      const customTemplate = Template.fromStack(customDomainStack);

      customTemplate.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          Aliases: ['www.example.com']
        }
      });

      expect(customDomainStack.websiteUrl).toBe('https://www.example.com');
    });
  });

  // Environment-specific configuration tests
  describe('Environment Configuration', () => {
    test('production environment has retention policy', () => {
      const prodStack = new FrontendStack(app, 'ProdFrontendStack', {
        config: { ...config, environment: 'prod' },
        apiUrl: 'https://api.example.com'
      });
      const prodTemplate = Template.fromStack(prodStack);

      prodTemplate.hasResourceProperties('AWS::S3::Bucket', {
        DeletionPolicy: 'Retain'
      });
    });

    test('development environment allows resource deletion', () => {
      template.hasResourceProperties('AWS::S3::Bucket', {
        DeletionPolicy: 'Delete'
      });
    });

    test('staging environment configuration', () => {
      const stagingStack = new FrontendStack(app, 'StagingFrontendStack', {
        config: { ...config, environment: 'staging' },
        apiUrl: 'https://api-staging.example.com'
      });

      expect(stagingStack.websiteUrl).toBeDefined();
    });
  });

  // Resource count validation
  describe('Resource Count Validation', () => {
    test('has expected number of resources', () => {
      template.resourceCountIs('AWS::S3::Bucket', 1);
      template.resourceCountIs('AWS::CloudFront::Distribution', 1);
      template.resourceCountIs('AWS::CloudFront::CloudFrontOriginAccessIdentity', 1);
      template.resourceCountIs('AWS::CloudFront::CachePolicy', 1);
      template.resourceCountIs('AWS::CloudFront::ResponseHeadersPolicy', 1);
      template.resourceCountIs('AWS::IAM::Role', 1);
      template.resourceCountIs('AWS::CloudWatch::Dashboard', 1);
      template.resourceCountIs('AWS::CloudWatch::Alarm', 2);
    });
  });

  // Error handling and validation tests
  describe('Error Handling', () => {
    test('validates domain and certificate configuration', () => {
      expect(() => {
        new FrontendStack(app, 'InvalidDomainStack', {
          config: {
            ...config,
            domainName: 'example.com'
            // Missing certificateArn
          },
          apiUrl: 'https://api.example.com'
        });
      }).toThrow();
    });

    test('validates certificate ARN region', () => {
      expect(() => {
        new FrontendStack(app, 'InvalidCertStack', {
          config: {
            ...config,
            domainName: 'example.com',
            certificateArn: 'arn:aws:acm:us-west-2:123456789:certificate/abc123'
          },
          apiUrl: 'https://api.example.com'
        });
      }).toThrow();
    });
  });
});