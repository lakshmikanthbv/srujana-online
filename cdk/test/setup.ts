/**
 * Jest setup file for CDK tests
 * This file runs before each test suite
 */

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.AWS_REGION = 'ap-south-1';
process.env.AWS_DEFAULT_REGION = 'ap-south-1';

// Set up environment for CDK testing
// CDK tests don't make actual AWS API calls during synthesis

// Increase timeout for CDK synthesis operations
jest.setTimeout(30000);

// Global test utilities
declare global {
  namespace jest {
    interface Matchers<R> {
      toHaveValidCloudFormationTemplate(): R;
      toHaveSecureConfiguration(): R;
    }
  }
}

// Custom Jest matchers for CDK testing
expect.extend({
  toHaveValidCloudFormationTemplate(received: any) {
    const template = received;
    
    if (!template || typeof template !== 'object') {
      return {
        message: () => 'Expected a valid CloudFormation template object',
        pass: false
      };
    }

    // Check required CloudFormation template properties
    const requiredProperties = ['AWSTemplateFormatVersion', 'Resources'];
    const missingProperties = requiredProperties.filter(prop => !template[prop]);
    
    if (missingProperties.length > 0) {
      return {
        message: () => `Template missing required properties: ${missingProperties.join(', ')}`,
        pass: false
      };
    }

    // Validate resources
    if (typeof template.Resources !== 'object' || Object.keys(template.Resources).length === 0) {
      return {
        message: () => 'Template must have at least one resource',
        pass: false
      };
    }

    // Validate each resource
    for (const [logicalId, resource] of Object.entries(template.Resources)) {
      const res = resource as any;
      if (!res.Type || typeof res.Type !== 'string' || !res.Type.startsWith('AWS::')) {
        return {
          message: () => `Resource ${logicalId} has invalid Type: ${res.Type}`,
          pass: false
        };
      }
    }

    return {
      message: () => 'Template is a valid CloudFormation template',
      pass: true
    };
  },

  toHaveSecureConfiguration(received: any) {
    const template = received;
    
    if (!template || !template.Resources) {
      return {
        message: () => 'Expected a CloudFormation template with Resources',
        pass: false
      };
    }

    const securityIssues: string[] = [];

    // Check S3 buckets for security configuration
    Object.entries(template.Resources).forEach(([logicalId, resource]: [string, any]) => {
      if (resource.Type === 'AWS::S3::Bucket') {
        const props = resource.Properties || {};
        
        // Check public access block
        if (!props.PublicAccessBlockConfiguration) {
          securityIssues.push(`S3 bucket ${logicalId} missing PublicAccessBlockConfiguration`);
        } else {
          const pab = props.PublicAccessBlockConfiguration;
          if (!pab.BlockPublicAcls || !pab.BlockPublicPolicy || 
              !pab.IgnorePublicAcls || !pab.RestrictPublicBuckets) {
            securityIssues.push(`S3 bucket ${logicalId} has insecure PublicAccessBlockConfiguration`);
          }
        }

        // Check encryption
        if (!props.BucketEncryption) {
          securityIssues.push(`S3 bucket ${logicalId} missing encryption configuration`);
        }
      }

      // Check Lambda functions for security
      if (resource.Type === 'AWS::Lambda::Function') {
        const props = resource.Properties || {};
        
        // Check for reserved concurrency (helps prevent abuse)
        if (!props.ReservedConcurrentExecutions) {
          securityIssues.push(`Lambda function ${logicalId} missing ReservedConcurrentExecutions`);
        }

        // Check for dead letter queue
        if (!props.DeadLetterConfig) {
          securityIssues.push(`Lambda function ${logicalId} missing DeadLetterConfig`);
        }
      }

      // Check CloudFront distributions
      if (resource.Type === 'AWS::CloudFront::Distribution') {
        const props = resource.Properties || {};
        const config = props.DistributionConfig || {};
        
        // Check for HTTPS redirect
        if (config.DefaultCacheBehavior?.ViewerProtocolPolicy !== 'redirect-to-https') {
          securityIssues.push(`CloudFront distribution ${logicalId} not enforcing HTTPS`);
        }
      }
    });

    if (securityIssues.length > 0) {
      return {
        message: () => `Security issues found:\n${securityIssues.join('\n')}`,
        pass: false
      };
    }

    return {
      message: () => 'Template has secure configuration',
      pass: true
    };
  }
});

// Console log suppression for cleaner test output
const originalConsoleLog = console.log;
const originalConsoleWarn = console.warn;
const originalConsoleError = console.error;

beforeAll(() => {
  // Suppress CDK synthesis logs during testing unless in verbose mode
  if (!process.env.VERBOSE_TESTS) {
    console.log = jest.fn();
    console.warn = jest.fn();
    console.error = jest.fn();
  }
});

afterAll(() => {
  // Restore console methods
  console.log = originalConsoleLog;
  console.warn = originalConsoleWarn;
  console.error = originalConsoleError;
});

// Test data factories
export const createTestConfig = (overrides: Partial<any> = {}) => ({
  environment: 'dev' as const,
  region: 'ap-south-1' as const,
  mongodbUri: 'mongodb://test-database',
  jwtSecret: 'test-secret-that-is-long-enough-for-security-validation',
  ...overrides
});

export const createProdConfig = (overrides: Partial<any> = {}) => ({
  environment: 'prod' as const,
  region: 'ap-south-1' as const,
  mongodbUri: 'mongodb+srv://prod-user:password@cluster.mongodb.net/prod',
  jwtSecret: 'production-secret-that-is-very-long-and-secure-for-jwt-signing',
  domainName: 'www.srujanaonline.com',
  certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/prod-cert',
  ...overrides
});

// Test utilities
export const getResourcesByType = (template: any, resourceType: string) => {
  if (!template.Resources) return [];
  
  return Object.entries(template.Resources)
    .filter(([_, resource]: [string, any]) => resource.Type === resourceType)
    .map(([logicalId, resource]) => ({ logicalId, resource: resource as any }));
};

export const getResourceProperties = (template: any, resourceType: string, logicalId?: string) => {
  const resources = getResourcesByType(template, resourceType);
  
  if (logicalId) {
    const resource = resources.find(r => r.logicalId === logicalId);
    return resource?.resource?.Properties;
  }
  
  return resources.map(r => r.resource?.Properties);
};

export const validateResourceCount = (template: any, expectedCounts: Record<string, number>) => {
  Object.entries(expectedCounts).forEach(([resourceType, expectedCount]) => {
    const actualCount = getResourcesByType(template, resourceType).length;
    if (actualCount !== expectedCount) {
      throw new Error(
        `Expected ${expectedCount} resources of type ${resourceType}, but found ${actualCount}`
      );
    }
  });
};

// Performance monitoring for tests
let testStartTime: number;

beforeEach(() => {
  testStartTime = Date.now();
});

afterEach(() => {
  const testDuration = Date.now() - testStartTime;
  if (testDuration > 10000) { // 10 seconds
    console.warn(`Test took ${testDuration}ms - consider optimizing`);
  }
});