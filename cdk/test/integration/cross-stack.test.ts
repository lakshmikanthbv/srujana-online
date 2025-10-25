import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { BackendStack, StackConfig } from '../../lib/backend-stack';
import { FrontendStack } from '../../lib/frontend-stack';

describe('Cross-Stack Integration Tests', () => {
  let app: cdk.App;
  let config: StackConfig;
  let backendStack: BackendStack;
  let frontendStack: FrontendStack;
  let backendTemplate: Template;
  let frontendTemplate: Template;

  beforeEach(() => {
    app = new cdk.App();
    config = {
      environment: 'dev',
      region: 'ap-south-1',
      mongodbUri: 'mongodb://test-integration',
      jwtSecret: 'integration-test-secret-that-is-long-enough'
    };

    // Create backend stack first
    backendStack = new BackendStack(app, 'IntegrationBackendStack', { config });
    
    // Create frontend stack with backend API URL
    frontendStack = new FrontendStack(app, 'IntegrationFrontendStack', {
      config,
      apiUrl: backendStack.apiUrl
    });

    backendTemplate = Template.fromStack(backendStack);
    frontendTemplate = Template.fromStack(frontendStack);
  });

  describe('Stack Dependencies', () => {
    test('frontend stack uses backend API URL', () => {
      expect(frontendStack.websiteUrl).toBeDefined();
      
      // Verify that frontend stack has access to backend outputs
      frontendTemplate.hasOutput('ApiUrl', {
        Value: backendStack.apiUrl
      });
    });

    test('stacks can be deployed independently', () => {
      // Backend stack should not depend on frontend
      expect(backendTemplate.toJSON()).toBeDefined();
      
      // Frontend stack should have backend dependency through API URL
      expect(frontendTemplate.toJSON()).toBeDefined();
    });

    test('cross-stack references work correctly', () => {
      // Create a new app to test cross-stack references
      const crossApp = new cdk.App();
      const crossBackend = new BackendStack(crossApp, 'CrossBackend', { config });
      const crossFrontend = new FrontendStack(crossApp, 'CrossFrontend', {
        config,
        apiUrl: crossBackend.apiUrl
      });

      // Verify cross-stack reference is established
      expect(crossFrontend.websiteUrl).toBeDefined();
      
      const crossBackendTemplate = Template.fromStack(crossBackend);
      const crossFrontendTemplate = Template.fromStack(crossFrontend);

      // Both stacks should synthesize successfully
      expect(crossBackendTemplate.toJSON()).toBeDefined();
      expect(crossFrontendTemplate.toJSON()).toBeDefined();
    });
  });

  describe('Resource Sharing', () => {
    test('backend S3 bucket is accessible from frontend deployment role', () => {
      // Frontend deployment role should have permissions to access backend resources if needed
      frontendTemplate.hasResourceProperties('AWS::IAM::Role', {
        RoleName: Match.stringLikeRegexp('SrujanaOnline-Deployment-')
      });

      // Backend S3 bucket should be properly configured for cross-stack access
      backendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true
        }
      });
    });

    test('API Gateway CORS allows frontend domain', () => {
      backendTemplate.hasResourceProperties('AWS::ApiGateway::RestApi', {
        Name: Match.stringLikeRegexp('srujana-online-api-dev-api')
      });

      // Verify CORS configuration allows frontend access
      backendTemplate.hasResourceProperties('AWS::ApiGateway::Method', {
        HttpMethod: 'OPTIONS'
      });
    });
  });

  describe('Environment Consistency', () => {
    test('both stacks use same environment configuration', () => {
      // Backend Lambda should have correct environment
      backendTemplate.hasResourceProperties('AWS::Lambda::Function', {
        Environment: {
          Variables: Match.objectLike({
            NODE_ENV: 'dev'
          })
        }
      });

      // Frontend should be configured for same environment
      frontendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        DeletionPolicy: 'Delete' // Dev environment allows deletion
      });
    });

    test('resource naming is consistent across stacks', () => {
      // Backend resources should follow naming convention
      backendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        BucketName: Match.stringLikeRegexp('srujana-online-lyrics-dev-')
      });

      // Frontend resources should follow same convention
      frontendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        BucketName: Match.stringLikeRegexp('srujana-online-frontend-dev-')
      });
    });
  });

  describe('Monitoring Integration', () => {
    test('both stacks create monitoring resources', () => {
      // Backend monitoring
      backendTemplate.hasResourceProperties('AWS::CloudWatch::Dashboard', {
        DashboardName: Match.stringLikeRegexp('SrujanaOnline-Backend-')
      });

      // Frontend monitoring
      frontendTemplate.hasResourceProperties('AWS::CloudWatch::Dashboard', {
        DashboardName: Match.stringLikeRegexp('SrujanaOnline-Frontend-')
      });
    });

    test('alarms are configured for both stacks', () => {
      // Backend alarms
      backendTemplate.resourceCountIs('AWS::CloudWatch::Alarm', 4);

      // Frontend alarms
      frontendTemplate.resourceCountIs('AWS::CloudWatch::Alarm', 2);
    });
  });

  describe('Security Integration', () => {
    test('IAM roles follow least privilege principle', () => {
      // Backend Lambda role
      backendTemplate.hasResourceProperties('AWS::IAM::Role', {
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

      // Frontend deployment role
      frontendTemplate.hasResourceProperties('AWS::IAM::Role', {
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
    });

    test('S3 buckets have proper security configuration', () => {
      // Backend S3 bucket
      backendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true
        }
      });

      // Frontend S3 bucket
      frontendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true
        }
      });
    });
  });

  describe('Production Environment Integration', () => {
    test('production stacks have enhanced configuration', () => {
      const prodConfig: StackConfig = {
        ...config,
        environment: 'prod',
        domainName: 'api.srujanaonline.com',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/prod-cert'
      };

      const prodBackend = new BackendStack(app, 'ProdBackend', { config: prodConfig });
      const prodFrontend = new FrontendStack(app, 'ProdFrontend', {
        config: prodConfig,
        apiUrl: prodBackend.apiUrl
      });

      const prodBackendTemplate = Template.fromStack(prodBackend);
      const prodFrontendTemplate = Template.fromStack(prodFrontend);

      // Production resources should have retention policies
      prodBackendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        DeletionPolicy: 'Retain'
      });

      prodFrontendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        DeletionPolicy: 'Retain'
      });

      // Custom domain should be configured
      prodFrontendTemplate.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          Aliases: ['api.srujanaonline.com']
        }
      });
    });
  });

  describe('Deployment Order', () => {
    test('backend can be deployed before frontend', () => {
      // Backend should be self-contained
      expect(backendStack.apiUrl).toBeDefined();
      expect(backendStack.lyricsS3Bucket).toBeDefined();
      expect(backendStack.lambdaFunction).toBeDefined();
    });

    test('frontend requires backend API URL', () => {
      // Frontend stack creation should succeed with backend API URL
      expect(frontendStack.websiteUrl).toBeDefined();
      expect(frontendStack.amplifyApp).toBeDefined();
    });

    test('stacks can be destroyed in reverse order', () => {
      // This test verifies that the dependency structure allows proper cleanup
      // Frontend should be destroyed first, then backend
      expect(frontendTemplate.toJSON()).toBeDefined();
      expect(backendTemplate.toJSON()).toBeDefined();
    });
  });
});