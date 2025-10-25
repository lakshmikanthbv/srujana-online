import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { BackendStack, StackConfig } from '../../lib/backend-stack';
import { FrontendStack } from '../../lib/frontend-stack';

describe('CloudFormation Template Snapshots', () => {
  let app: cdk.App;
  let config: StackConfig;

  beforeEach(() => {
    app = new cdk.App();
    config = {
      environment: 'dev',
      region: 'ap-south-1',
      mongodbUri: 'mongodb://snapshot-test',
      jwtSecret: 'snapshot-test-secret-that-is-long-enough-for-security'
    };
  });

  describe('Backend Stack Snapshots', () => {
    test('development environment template matches snapshot', () => {
      const stack = new BackendStack(app, 'SnapshotBackendDev', { config });
      const template = Template.fromStack(stack);
      
      expect(template.toJSON()).toMatchSnapshot('backend-dev-template.json');
    });

    test('staging environment template matches snapshot', () => {
      const stagingConfig = { ...config, environment: 'staging' as const };
      const stack = new BackendStack(app, 'SnapshotBackendStaging', { config: stagingConfig });
      const template = Template.fromStack(stack);
      
      expect(template.toJSON()).toMatchSnapshot('backend-staging-template.json');
    });

    test('production environment template matches snapshot', () => {
      const prodConfig = { 
        ...config, 
        environment: 'prod' as const,
        domainName: 'api.srujanaonline.com',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/prod-cert'
      };
      const stack = new BackendStack(app, 'SnapshotBackendProd', { config: prodConfig });
      const template = Template.fromStack(stack);
      
      expect(template.toJSON()).toMatchSnapshot('backend-prod-template.json');
    });

    test('backend template has consistent structure', () => {
      const stack = new BackendStack(app, 'SnapshotBackendStructure', { config });
      const template = Template.fromStack(stack);
      const templateJson = template.toJSON();

      // Verify template has expected top-level sections
      expect(templateJson).toHaveProperty('AWSTemplateFormatVersion');
      expect(templateJson).toHaveProperty('Resources');
      expect(templateJson).toHaveProperty('Outputs');
      expect(templateJson).toHaveProperty('Parameters');

      // Verify resource types are present
      const resources = templateJson.Resources;
      const resourceTypes = Object.values(resources).map((resource: any) => resource.Type);
      
      expect(resourceTypes).toContain('AWS::Lambda::Function');
      expect(resourceTypes).toContain('AWS::ApiGateway::RestApi');
      expect(resourceTypes).toContain('AWS::S3::Bucket');
      expect(resourceTypes).toContain('AWS::IAM::Role');
      expect(resourceTypes).toContain('AWS::Logs::LogGroup');
      expect(resourceTypes).toContain('AWS::SQS::Queue');
      expect(resourceTypes).toContain('AWS::CloudWatch::Dashboard');
      expect(resourceTypes).toContain('AWS::CloudWatch::Alarm');
    });
  });

  describe('Frontend Stack Snapshots', () => {
    test('development environment template matches snapshot', () => {
      const stack = new FrontendStack(app, 'SnapshotFrontendDev', {
        config,
        apiUrl: 'https://api-dev.example.com'
      });
      const template = Template.fromStack(stack);
      
      expect(template.toJSON()).toMatchSnapshot('frontend-dev-template.json');
    });

    test('staging environment template matches snapshot', () => {
      const stagingConfig = { ...config, environment: 'staging' as const };
      const stack = new FrontendStack(app, 'SnapshotFrontendStaging', {
        config: stagingConfig,
        apiUrl: 'https://api-staging.example.com'
      });
      const template = Template.fromStack(stack);
      
      expect(template.toJSON()).toMatchSnapshot('frontend-staging-template.json');
    });

    test('production environment with custom domain matches snapshot', () => {
      const prodConfig = { 
        ...config, 
        environment: 'prod' as const,
        domainName: 'www.srujanaonline.com',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/prod-cert'
      };
      const stack = new FrontendStack(app, 'SnapshotFrontendProd', {
        config: prodConfig,
        apiUrl: 'https://api.srujanaonline.com'
      });
      const template = Template.fromStack(stack);
      
      expect(template.toJSON()).toMatchSnapshot('frontend-prod-template.json');
    });

    test('frontend template has consistent structure', () => {
      const stack = new FrontendStack(app, 'SnapshotFrontendStructure', {
        config,
        apiUrl: 'https://api.example.com'
      });
      const template = Template.fromStack(stack);
      const templateJson = template.toJSON();

      // Verify template has expected top-level sections
      expect(templateJson).toHaveProperty('AWSTemplateFormatVersion');
      expect(templateJson).toHaveProperty('Resources');
      expect(templateJson).toHaveProperty('Outputs');

      // Verify resource types are present
      const resources = templateJson.Resources;
      const resourceTypes = Object.values(resources).map((resource: any) => resource.Type);
      
      expect(resourceTypes).toContain('AWS::S3::Bucket');
      expect(resourceTypes).toContain('AWS::CloudFront::Distribution');
      expect(resourceTypes).toContain('AWS::CloudFront::CloudFrontOriginAccessIdentity');
      expect(resourceTypes).toContain('AWS::CloudFront::CachePolicy');
      expect(resourceTypes).toContain('AWS::CloudFront::ResponseHeadersPolicy');
      expect(resourceTypes).toContain('AWS::IAM::Role');
      expect(resourceTypes).toContain('AWS::CloudWatch::Dashboard');
      expect(resourceTypes).toContain('AWS::CloudWatch::Alarm');
    });
  });

  describe('Construct Snapshots', () => {
    test('LambdaApi construct template matches snapshot', () => {
      const stack = new cdk.Stack(app, 'LambdaApiSnapshot');
      const bucket = new cdk.aws_s3.Bucket(stack, 'TestBucket');
      
      // Import the construct
      const { LambdaApi } = require('../../lib/constructs/lambda-api');
      
      new LambdaApi(stack, 'TestLambdaApi', {
        functionName: 'snapshot-test-function',
        environment: {
          NODE_ENV: 'dev',
          MONGODB_URI: 'mongodb://localhost:27017/test',
          JWT_SECRET: 'snapshot-test-secret-that-is-long-enough'
        },
        lyricsS3Bucket: bucket
      });

      const template = Template.fromStack(stack);
      expect(template.toJSON()).toMatchSnapshot('lambda-api-construct.json');
    });

    test('StaticWebsite construct template matches snapshot', () => {
      const stack = new cdk.Stack(app, 'StaticWebsiteSnapshot', {
        env: { account: '123456789012', region: 'us-east-1' }
      });
      
      // Import the construct
      const { StaticWebsite } = require('../../lib/constructs/static-website');
      
      new StaticWebsite(stack, 'TestStaticWebsite', {
        bucketName: 'snapshot-test-website-bucket',
        environment: 'dev',
        apiUrl: 'https://api.example.com'
      });

      const template = Template.fromStack(stack);
      expect(template.toJSON()).toMatchSnapshot('static-website-construct.json');
    });
  });

  describe('Template Validation', () => {
    test('backend template is valid CloudFormation', () => {
      const stack = new BackendStack(app, 'ValidationBackend', { config });
      const template = Template.fromStack(stack);
      const templateJson = template.toJSON();

      // Basic CloudFormation template validation
      expect(templateJson.AWSTemplateFormatVersion).toBe('2010-09-09');
      expect(typeof templateJson.Resources).toBe('object');
      expect(Object.keys(templateJson.Resources).length).toBeGreaterThan(0);

      // Verify all resources have required properties
      Object.entries(templateJson.Resources).forEach(([logicalId, resource]: [string, any]) => {
        expect(resource).toHaveProperty('Type');
        expect(typeof resource.Type).toBe('string');
        expect(resource.Type).toMatch(/^AWS::/);
        
        if (resource.Properties) {
          expect(typeof resource.Properties).toBe('object');
        }
      });
    });

    test('frontend template is valid CloudFormation', () => {
      const stack = new FrontendStack(app, 'ValidationFrontend', {
        config,
        apiUrl: 'https://api.example.com'
      });
      const template = Template.fromStack(stack);
      const templateJson = template.toJSON();

      // Basic CloudFormation template validation
      expect(templateJson.AWSTemplateFormatVersion).toBe('2010-09-09');
      expect(typeof templateJson.Resources).toBe('object');
      expect(Object.keys(templateJson.Resources).length).toBeGreaterThan(0);

      // Verify all resources have required properties
      Object.entries(templateJson.Resources).forEach(([logicalId, resource]: [string, any]) => {
        expect(resource).toHaveProperty('Type');
        expect(typeof resource.Type).toBe('string');
        expect(resource.Type).toMatch(/^AWS::/);
        
        if (resource.Properties) {
          expect(typeof resource.Properties).toBe('object');
        }
      });
    });

    test('templates have no circular dependencies', () => {
      const backendStack = new BackendStack(app, 'CircularTestBackend', { config });
      const frontendStack = new FrontendStack(app, 'CircularTestFrontend', {
        config,
        apiUrl: backendStack.apiUrl
      });

      const backendTemplate = Template.fromStack(backendStack);
      const frontendTemplate = Template.fromStack(frontendStack);

      // Both templates should synthesize without circular dependency errors
      expect(backendTemplate.toJSON()).toBeDefined();
      expect(frontendTemplate.toJSON()).toBeDefined();
    });

    test('templates have consistent resource naming', () => {
      const stack = new BackendStack(app, 'NamingTestBackend', { config });
      const template = Template.fromStack(stack);
      const templateJson = template.toJSON();

      // Check that resource logical IDs follow consistent naming patterns
      const resourceIds = Object.keys(templateJson.Resources);
      
      // Lambda function should have predictable naming
      const lambdaResources = resourceIds.filter(id => 
        templateJson.Resources[id].Type === 'AWS::Lambda::Function'
      );
      expect(lambdaResources.length).toBe(1);
      expect(lambdaResources[0]).toMatch(/ApiFunction/);

      // S3 bucket should have predictable naming
      const s3Resources = resourceIds.filter(id => 
        templateJson.Resources[id].Type === 'AWS::S3::Bucket'
      );
      expect(s3Resources.length).toBe(1);
      expect(s3Resources[0]).toMatch(/LyricsStorageBucket/);
    });
  });

  describe('Template Diff Detection', () => {
    test('detects changes between environments', () => {
      const devStack = new BackendStack(app, 'DiffTestDev', { config });
      const prodConfig = { ...config, environment: 'prod' as const };
      const prodStack = new BackendStack(app, 'DiffTestProd', { config: prodConfig });

      const devTemplate = Template.fromStack(devStack);
      const prodTemplate = Template.fromStack(prodStack);

      const devJson = devTemplate.toJSON();
      const prodJson = prodTemplate.toJSON();

      // Templates should be different due to environment-specific configuration
      expect(devJson).not.toEqual(prodJson);

      // Specific differences we expect
      const devS3 = Object.values(devJson.Resources).find((r: any) => r.Type === 'AWS::S3::Bucket');
      const prodS3 = Object.values(prodJson.Resources).find((r: any) => r.Type === 'AWS::S3::Bucket');

      expect(devS3).toHaveProperty('DeletionPolicy', 'Delete');
      expect(prodS3).toHaveProperty('DeletionPolicy', 'Retain');
    });

    test('templates are deterministic', () => {
      // Create the same stack twice
      const stack1 = new BackendStack(app, 'DeterministicTest1', { config });
      const stack2 = new BackendStack(app, 'DeterministicTest2', { config });

      const template1 = Template.fromStack(stack1);
      const template2 = Template.fromStack(stack2);

      const json1 = template1.toJSON();
      const json2 = template2.toJSON();

      // Remove stack-specific identifiers for comparison
      const normalizeTemplate = (template: any) => {
        const normalized = JSON.parse(JSON.stringify(template));
        
        // Remove stack-specific references that would differ
        Object.keys(normalized.Resources || {}).forEach(key => {
          if (normalized.Resources[key].Properties?.BucketName) {
            // Normalize bucket names that include account ID
            normalized.Resources[key].Properties.BucketName = 
              normalized.Resources[key].Properties.BucketName.replace(/-\d{12}$/, '-ACCOUNT');
          }
        });

        return normalized;
      };

      const normalized1 = normalizeTemplate(json1);
      const normalized2 = normalizeTemplate(json2);

      // Templates should be identical after normalization
      expect(normalized1.Resources).toEqual(normalized2.Resources);
    });
  });
});