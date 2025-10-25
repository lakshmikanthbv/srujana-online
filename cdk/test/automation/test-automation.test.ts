import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { BackendStack, StackConfig } from '../../lib/backend-stack';
import { FrontendStack } from '../../lib/frontend-stack';

describe('Test Automation and Continuous Validation', () => {
  let app: cdk.App;
  let config: StackConfig;

  beforeEach(() => {
    app = new cdk.App();
    config = {
      environment: 'dev',
      region: 'ap-south-1',
      mongodbUri: 'mongodb://automation-test',
      jwtSecret: 'automation-test-secret-that-is-long-enough-for-security'
    };
  });

  describe('Deployment Validation', () => {
    test('stacks can be synthesized without errors', () => {
      expect(() => {
        const backendStack = new BackendStack(app, 'AutomationBackend', { config });
        const frontendStack = new FrontendStack(app, 'AutomationFrontend', {
          config,
          apiUrl: backendStack.apiUrl
        });

        Template.fromStack(backendStack);
        Template.fromStack(frontendStack);
      }).not.toThrow();
    });

    test('all environments can be synthesized', () => {
      const environments: Array<StackConfig['environment']> = ['dev', 'staging', 'prod'];

      environments.forEach(env => {
        expect(() => {
          const envConfig = { ...config, environment: env };
          const backendStack = new BackendStack(app, `AutomationBackend${env}`, { config: envConfig });
          const frontendStack = new FrontendStack(app, `AutomationFrontend${env}`, {
            config: envConfig,
            apiUrl: backendStack.apiUrl
          });

          Template.fromStack(backendStack);
          Template.fromStack(frontendStack);
        }).not.toThrow();
      });
    });

    test('stacks have valid CloudFormation syntax', () => {
      const backendStack = new BackendStack(app, 'SyntaxBackend', { config });
      const frontendStack = new FrontendStack(app, 'SyntaxFrontend', {
        config,
        apiUrl: backendStack.apiUrl
      });

      const backendTemplate = Template.fromStack(backendStack);
      const frontendTemplate = Template.fromStack(frontendStack);

      // Validate CloudFormation template structure
      const validateTemplate = (template: Template) => {
        const json = template.toJSON();
        
        expect(json).toHaveProperty('AWSTemplateFormatVersion');
        expect(json).toHaveProperty('Resources');
        expect(typeof json.Resources).toBe('object');
        expect(Object.keys(json.Resources).length).toBeGreaterThan(0);

        // Validate each resource
        Object.entries(json.Resources).forEach(([logicalId, resource]: [string, any]) => {
          expect(resource).toHaveProperty('Type');
          expect(typeof resource.Type).toBe('string');
          expect(resource.Type).toMatch(/^AWS::/);
        });
      };

      validateTemplate(backendTemplate);
      validateTemplate(frontendTemplate);
    });
  });

  describe('Resource Validation', () => {
    test('all required resources are present in backend stack', () => {
      const stack = new BackendStack(app, 'ResourceValidationBackend', { config });
      const template = Template.fromStack(stack);

      // Required resource types
      const requiredResources = [
        'AWS::Lambda::Function',
        'AWS::ApiGateway::RestApi',
        'AWS::S3::Bucket',
        'AWS::IAM::Role',
        'AWS::Logs::LogGroup',
        'AWS::SQS::Queue',
        'AWS::CloudWatch::Dashboard',
        'AWS::CloudWatch::Alarm'
      ];

      requiredResources.forEach(resourceType => {
        expect(() => template.resourceCountIs(resourceType, 1)).not.toThrow();
      });
    });

    test('all required resources are present in frontend stack', () => {
      const stack = new FrontendStack(app, 'ResourceValidationFrontend', {
        config,
        apiUrl: 'https://api.example.com'
      });
      const template = Template.fromStack(stack);

      // Required resource types
      const requiredResources = [
        'AWS::S3::Bucket',
        'AWS::CloudFront::Distribution',
        'AWS::CloudFront::CloudFrontOriginAccessIdentity',
        'AWS::CloudFront::CachePolicy',
        'AWS::CloudFront::ResponseHeadersPolicy',
        'AWS::IAM::Role',
        'AWS::CloudWatch::Dashboard',
        'AWS::CloudWatch::Alarm'
      ];

      requiredResources.forEach(resourceType => {
        expect(() => template.resourceCountIs(resourceType, 1)).not.toThrow();
      });
    });

    test('resource properties meet security requirements', () => {
      const backendStack = new BackendStack(app, 'SecurityValidationBackend', { config });
      const frontendStack = new FrontendStack(app, 'SecurityValidationFrontend', {
        config,
        apiUrl: backendStack.apiUrl
      });

      const backendTemplate = Template.fromStack(backendStack);
      const frontendTemplate = Template.fromStack(frontendStack);

      // Backend security validations
      backendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true
        }
      });

      // Frontend security validations
      frontendTemplate.hasResourceProperties('AWS::S3::Bucket', {
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true
        }
      });

      frontendTemplate.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
        ResponseHeadersPolicyConfig: {
          SecurityHeadersConfig: Match.objectLike({
            ContentTypeOptions: { Override: true },
            FrameOptions: { FrameOption: 'DENY', Override: true }
          })
        }
      });
    });
  });

  describe('Configuration Validation', () => {
    test('environment-specific configurations are applied correctly', () => {
      const environments = [
        { env: 'dev', expectedDeletionPolicy: 'Delete' },
        { env: 'staging', expectedDeletionPolicy: 'Delete' },
        { env: 'prod', expectedDeletionPolicy: 'Retain' }
      ] as const;

      environments.forEach(({ env, expectedDeletionPolicy }) => {
        const envConfig = { ...config, environment: env };
        const stack = new BackendStack(app, `ConfigValidation${env}`, { config: envConfig });
        const template = Template.fromStack(stack);

        template.hasResourceProperties('AWS::S3::Bucket', {
          DeletionPolicy: expectedDeletionPolicy
        });
      });
    });

    test('custom domain configuration is validated', () => {
      const customDomainConfig = {
        ...config,
        environment: 'prod' as const,
        domainName: 'www.srujanaonline.com',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/test-cert'
      };

      const frontendStack = new FrontendStack(app, 'CustomDomainValidation', {
        config: customDomainConfig,
        apiUrl: 'https://api.srujanaonline.com'
      });

      const template = Template.fromStack(frontendStack);

      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          Aliases: ['www.srujanaonline.com']
        }
      });
    });

    test('invalid configurations throw appropriate errors', () => {
      // Invalid environment
      expect(() => {
        new BackendStack(app, 'InvalidEnv', {
          config: { ...config, environment: 'invalid' as any }
        });
      }).toThrow();

      // Invalid MongoDB URI
      expect(() => {
        new BackendStack(app, 'InvalidMongo', {
          config: { ...config, mongodbUri: 'invalid-uri' }
        });
      }).toThrow();

      // Short JWT secret
      expect(() => {
        new BackendStack(app, 'InvalidJWT', {
          config: { ...config, jwtSecret: 'short' }
        });
      }).toThrow();

      // Invalid domain configuration
      expect(() => {
        new FrontendStack(app, 'InvalidDomain', {
          config: { ...config, domainName: 'example.com' }, // Missing certificate
          apiUrl: 'https://api.example.com'
        });
      }).toThrow();
    });
  });

  describe('Performance Validation', () => {
    test('stack synthesis completes within reasonable time', async () => {
      const startTime = Date.now();

      const backendStack = new BackendStack(app, 'PerformanceBackend', { config });
      const frontendStack = new FrontendStack(app, 'PerformanceFrontend', {
        config,
        apiUrl: backendStack.apiUrl
      });

      Template.fromStack(backendStack);
      Template.fromStack(frontendStack);

      const endTime = Date.now();
      const synthesisTime = endTime - startTime;

      // Synthesis should complete within 10 seconds
      expect(synthesisTime).toBeLessThan(10000);
    });

    test('templates are not excessively large', () => {
      const backendStack = new BackendStack(app, 'SizeBackend', { config });
      const frontendStack = new FrontendStack(app, 'SizeFrontend', {
        config,
        apiUrl: backendStack.apiUrl
      });

      const backendTemplate = Template.fromStack(backendStack);
      const frontendTemplate = Template.fromStack(frontendStack);

      const backendSize = JSON.stringify(backendTemplate.toJSON()).length;
      const frontendSize = JSON.stringify(frontendTemplate.toJSON()).length;

      // Templates should be under 1MB (CloudFormation limit is 1MB)
      expect(backendSize).toBeLessThan(1024 * 1024);
      expect(frontendSize).toBeLessThan(1024 * 1024);

      // Templates should be reasonably sized (under 100KB for our use case)
      expect(backendSize).toBeLessThan(100 * 1024);
      expect(frontendSize).toBeLessThan(100 * 1024);
    });
  });

  describe('Regression Testing', () => {
    test('stack outputs remain consistent', () => {
      const backendStack = new BackendStack(app, 'RegressionBackend', { config });
      const frontendStack = new FrontendStack(app, 'RegressionFrontend', {
        config,
        apiUrl: backendStack.apiUrl
      });

      const backendTemplate = Template.fromStack(backendStack);
      const frontendTemplate = Template.fromStack(frontendStack);

      // Backend outputs
      const expectedBackendOutputs = ['ApiUrl', 'LyricsBucketName', 'LambdaFunctionName'];
      expectedBackendOutputs.forEach(outputName => {
        backendTemplate.hasOutput(outputName, Match.anyValue());
      });

      // Frontend outputs
      const expectedFrontendOutputs = [
        'WebsiteUrl', 
        'DistributionId', 
        'ApiUrl', 
        'S3BucketName', 
        'CustomDomainUrl',
        'DeploymentRoleArn'
      ];
      expectedFrontendOutputs.forEach(outputName => {
        frontendTemplate.hasOutput(outputName, Match.anyValue());
      });
    });

    test('resource counts remain stable', () => {
      const backendStack = new BackendStack(app, 'CountBackend', { config });
      const frontendStack = new FrontendStack(app, 'CountFrontend', {
        config,
        apiUrl: backendStack.apiUrl
      });

      const backendTemplate = Template.fromStack(backendStack);
      const frontendTemplate = Template.fromStack(frontendStack);

      // Backend resource counts
      const expectedBackendCounts = {
        'AWS::Lambda::Function': 1,
        'AWS::ApiGateway::RestApi': 1,
        'AWS::S3::Bucket': 1,
        'AWS::IAM::Role': 1,
        'AWS::Logs::LogGroup': 1,
        'AWS::SQS::Queue': 1,
        'AWS::CloudWatch::Dashboard': 1,
        'AWS::CloudWatch::Alarm': 4
      };

      Object.entries(expectedBackendCounts).forEach(([resourceType, count]) => {
        backendTemplate.resourceCountIs(resourceType, count);
      });

      // Frontend resource counts
      const expectedFrontendCounts = {
        'AWS::S3::Bucket': 1,
        'AWS::CloudFront::Distribution': 1,
        'AWS::CloudFront::CloudFrontOriginAccessIdentity': 1,
        'AWS::CloudFront::CachePolicy': 1,
        'AWS::CloudFront::ResponseHeadersPolicy': 1,
        'AWS::IAM::Role': 1,
        'AWS::CloudWatch::Dashboard': 1,
        'AWS::CloudWatch::Alarm': 2
      };

      Object.entries(expectedFrontendCounts).forEach(([resourceType, count]) => {
        frontendTemplate.resourceCountIs(resourceType, count);
      });
    });
  });

  describe('Continuous Integration Validation', () => {
    test('all test suites can run in CI environment', () => {
      // This test validates that our test setup works in CI
      const ciConfig = {
        ...config,
        mongodbUri: process.env.CI_MONGODB_URI || config.mongodbUri,
        jwtSecret: process.env.CI_JWT_SECRET || config.jwtSecret
      };

      expect(() => {
        const backendStack = new BackendStack(app, 'CIBackend', { config: ciConfig });
        const frontendStack = new FrontendStack(app, 'CIFrontend', {
          config: ciConfig,
          apiUrl: backendStack.apiUrl
        });

        Template.fromStack(backendStack);
        Template.fromStack(frontendStack);
      }).not.toThrow();
    });

    test('tests work with different Node.js versions', () => {
      // Validate that our tests work across Node.js versions
      const nodeVersion = process.version;
      expect(nodeVersion).toMatch(/^v\d+\.\d+\.\d+/);

      // Our CDK code should work with Node.js 18+
      const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
      expect(majorVersion).toBeGreaterThanOrEqual(18);
    });

    test('tests are deterministic and repeatable', () => {
      // Run the same test multiple times to ensure deterministic results
      const results = [];
      
      for (let i = 0; i < 3; i++) {
        const testApp = new cdk.App();
        const testStack = new BackendStack(testApp, `DeterministicTest${i}`, { config });
        const template = Template.fromStack(testStack);
        results.push(template.toJSON());
      }

      // All results should have the same structure (ignoring unique identifiers)
      const normalizeTemplate = (template: any) => {
        const normalized = JSON.parse(JSON.stringify(template));
        // Remove account-specific identifiers
        Object.keys(normalized.Resources || {}).forEach(key => {
          if (normalized.Resources[key].Properties?.BucketName) {
            normalized.Resources[key].Properties.BucketName = 
              normalized.Resources[key].Properties.BucketName.replace(/-\d{12}$/, '-ACCOUNT');
          }
        });
        return normalized;
      };

      const normalized = results.map(normalizeTemplate);
      expect(normalized[0]).toEqual(normalized[1]);
      expect(normalized[1]).toEqual(normalized[2]);
    });
  });
});