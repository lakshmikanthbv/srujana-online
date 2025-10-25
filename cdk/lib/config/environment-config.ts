import * as cdk from 'aws-cdk-lib';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';

/**
 * Environment configuration interface
 */
export interface EnvironmentConfig {
  environment: 'dev' | 'staging' | 'prod';
  region: string;
  account?: string;
  
  // Database configuration
  mongodbUri: string;
  
  // Security configuration
  jwtSecret: string;
  
  // Optional domain configuration
  domainName?: string;
  certificateArn?: string;
  
  // Application configuration
  logLevel?: string;
  corsOrigins?: string[];
  
  // Build configuration
  buildVersion?: string;
  buildTimestamp?: string;
}

/**
 * Configuration for environment variable management
 */
export interface EnvironmentVariableConfig {
  /**
   * Environment variables to store as plain text in Parameter Store
   */
  parameters?: Record<string, string>;
  
  /**
   * Sensitive environment variables to store in Secrets Manager
   */
  secrets?: Record<string, string>;
  
  /**
   * Environment variables to pass directly (not stored in AWS)
   */
  direct?: Record<string, string>;
}

/**
 * A construct that manages environment variables and secrets for the application
 * 
 * This construct provides centralized management of:
 * - Non-sensitive configuration via AWS Systems Manager Parameter Store
 * - Sensitive configuration via AWS Secrets Manager
 * - Build-time environment variables
 * - Environment-specific configuration validation
 * 
 * Features:
 * - Automatic parameter and secret creation
 * - Environment-specific naming conventions
 * - Secure access policies
 * - Configuration validation
 * - Build integration support
 * 
 * @example
 * ```typescript
 * const envConfig = new EnvironmentVariableManager(this, 'EnvConfig', {
 *   environment: 'prod',
 *   parameters: {
 *     LOG_LEVEL: 'info',
 *     CORS_ORIGINS: 'https://example.com'
 *   },
 *   secrets: {
 *     MONGODB_URI: 'mongodb+srv://...',
 *     JWT_SECRET: 'super-secret-key'
 *   }
 * });
 * ```
 */
export class EnvironmentVariableManager extends Construct {
  /** Parameter Store parameters created by this construct */
  public readonly parameters: Record<string, ssm.StringParameter> = {};
  
  /** Secrets Manager secrets created by this construct */
  public readonly secrets: Record<string, secretsmanager.Secret> = {};
  
  /** Direct environment variables (not stored in AWS) */
  public readonly directVariables: Record<string, string> = {};
  
  /** All environment variables combined for Lambda function */
  public readonly allEnvironmentVariables: Record<string, string> = {};
  
  private readonly environment: string;
  private readonly stackName: string;

  constructor(scope: Construct, id: string, config: EnvironmentVariableConfig & { environment: string }) {
    super(scope, id);
    
    this.environment = config.environment;
    this.stackName = cdk.Stack.of(this).stackName;
    
    // Create parameters in Parameter Store
    if (config.parameters) {
      this.createParameters(config.parameters);
    }
    
    // Create secrets in Secrets Manager
    if (config.secrets) {
      this.createSecrets(config.secrets);
    }
    
    // Store direct variables
    if (config.direct) {
      this.directVariables = { ...config.direct };
    }
    
    // Combine all environment variables
    this.combineEnvironmentVariables();
    
    // Add tags for resource management
    cdk.Tags.of(this).add('Component', 'EnvironmentConfig');
    cdk.Tags.of(this).add('Environment', this.environment);
  }

  /**
   * Creates parameters in AWS Systems Manager Parameter Store
   * @param parameters - Parameters to create
   */
  private createParameters(parameters: Record<string, string>): void {
    Object.entries(parameters).forEach(([key, value]) => {
      const parameterName = this.getParameterName(key);
      
      const parameter = new ssm.StringParameter(this, `Parameter-${key}`, {
        parameterName,
        stringValue: value,
        description: `${key} parameter for SrujanaOnline ${this.environment} environment`,
        tier: ssm.ParameterTier.STANDARD
      });
      
      this.parameters[key] = parameter;
      
      // Add to combined environment variables with parameter reference
      this.allEnvironmentVariables[key] = parameter.stringValue;
    });
  }

  /**
   * Creates secrets in AWS Secrets Manager
   * @param secrets - Secrets to create
   */
  private createSecrets(secrets: Record<string, string>): void {
    Object.entries(secrets).forEach(([key, value]) => {
      const secretName = this.getSecretName(key);
      
      const secret = new secretsmanager.Secret(this, `Secret-${key}`, {
        secretName,
        description: `${key} secret for SrujanaOnline ${this.environment} environment`,
        generateSecretString: {
          secretStringTemplate: JSON.stringify({ [key]: value }),
          generateStringKey: key,
          excludeCharacters: '"@/\\'
        }
      });
      
      this.secrets[key] = secret;
      
      // Add to combined environment variables with secret reference
      this.allEnvironmentVariables[key] = secret.secretValueFromJson(key).unsafeUnwrap();
    });
  }

  /**
   * Combines all environment variables into a single object
   */
  private combineEnvironmentVariables(): void {
    // Add direct variables
    Object.entries(this.directVariables).forEach(([key, value]) => {
      this.allEnvironmentVariables[key] = value;
    });
    
    // Add build-time variables
    this.allEnvironmentVariables.BUILD_VERSION = process.env.BUILD_VERSION || 'unknown';
    this.allEnvironmentVariables.BUILD_TIMESTAMP = new Date().toISOString();
    this.allEnvironmentVariables.DEPLOYMENT_ENVIRONMENT = this.environment;
    this.allEnvironmentVariables.DEPLOYMENT_REGION = cdk.Stack.of(this).region;
  }

  /**
   * Gets the parameter name with environment prefix
   * @param key - Parameter key
   * @returns Full parameter name
   */
  private getParameterName(key: string): string {
    return `/srujana-online/${this.environment}/${key.toLowerCase().replace(/_/g, '-')}`;
  }

  /**
   * Gets the secret name with environment prefix
   * @param key - Secret key
   * @returns Full secret name
   */
  private getSecretName(key: string): string {
    return `srujana-online/${this.environment}/${key.toLowerCase().replace(/_/g, '-')}`;
  }

  /**
   * Grants read access to all parameters and secrets to a principal
   * @param grantee - The principal to grant access to
   */
  public grantReadAccess(grantee: cdk.aws_iam.IGrantable): void {
    // Grant access to parameters
    Object.values(this.parameters).forEach(parameter => {
      parameter.grantRead(grantee);
    });
    
    // Grant access to secrets
    Object.values(this.secrets).forEach(secret => {
      secret.grantRead(grantee);
    });
  }

  /**
   * Gets environment variables for Lambda function
   * @param additionalVars - Additional environment variables to include
   * @returns Environment variables object
   */
  public getEnvironmentVariables(additionalVars?: Record<string, string>): Record<string, string> {
    return {
      ...this.allEnvironmentVariables,
      ...additionalVars
    };
  }

  /**
   * Creates a parameter if it doesn't exist
   * @param key - Parameter key
   * @param value - Parameter value
   * @param description - Parameter description
   */
  public addParameter(key: string, value: string, description?: string): ssm.StringParameter {
    if (this.parameters[key]) {
      return this.parameters[key];
    }
    
    const parameterName = this.getParameterName(key);
    
    const parameter = new ssm.StringParameter(this, `Parameter-${key}`, {
      parameterName,
      stringValue: value,
      description: description || `${key} parameter for SrujanaOnline ${this.environment} environment`,
      tier: ssm.ParameterTier.STANDARD
    });
    
    this.parameters[key] = parameter;
    this.allEnvironmentVariables[key] = parameter.stringValue;
    
    return parameter;
  }

  /**
   * Creates a secret if it doesn't exist
   * @param key - Secret key
   * @param value - Secret value
   * @param description - Secret description
   */
  public addSecret(key: string, value: string, description?: string): secretsmanager.Secret {
    if (this.secrets[key]) {
      return this.secrets[key];
    }
    
    const secretName = this.getSecretName(key);
    
    const secret = new secretsmanager.Secret(this, `Secret-${key}`, {
      secretName,
      description: description || `${key} secret for SrujanaOnline ${this.environment} environment`,
      secretStringValue: cdk.SecretValue.unsafePlainText(value)
    });
    
    this.secrets[key] = secret;
    this.allEnvironmentVariables[key] = secret.secretValue.unsafeUnwrap();
    
    return secret;
  }

  /**
   * Validates that required environment variables are present
   * @param requiredVars - Array of required variable names
   * @throws Error if required variables are missing
   */
  public validateRequiredVariables(requiredVars: string[]): void {
    const missingVars = requiredVars.filter(varName => 
      !this.allEnvironmentVariables[varName] && 
      !process.env[varName]
    );
    
    if (missingVars.length > 0) {
      throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
    }
  }

  /**
   * Gets configuration for a specific environment
   * @param environment - Environment name
   * @returns Environment configuration
   */
  public static getEnvironmentConfig(environment: string): Partial<EnvironmentConfig> {
    const baseConfig = {
      environment: environment as 'dev' | 'staging' | 'prod',
      region: process.env.AWS_REGION || 'ap-south-1',
      logLevel: environment === 'prod' ? 'info' : 'debug',
      buildVersion: process.env.BUILD_VERSION || 'unknown',
      buildTimestamp: new Date().toISOString()
    };

    switch (environment) {
      case 'prod':
        return {
          ...baseConfig,
          corsOrigins: [
            'https://d1xfxjajhxm5gs.cloudfront.net',
            'https://srujanaonline.com',
            'https://www.srujanaonline.com'
          ]
        };
      
      case 'staging':
        return {
          ...baseConfig,
          corsOrigins: [
            'https://staging.srujanaonline.com',
            'https://localhost:3000'
          ]
        };
      
      case 'dev':
        return {
          ...baseConfig,
          corsOrigins: [
            'https://localhost:3000',
            'http://localhost:3000',
            'https://dev.srujanaonline.com'
          ]
        };
      
      default:
        return baseConfig;
    }
  }

  /**
   * Creates environment-specific configuration from environment variables
   * @param environment - Environment name
   * @returns Environment configuration
   */
  public static createFromEnvironment(environment: string): EnvironmentVariableConfig & { environment: string } {
    // Required environment variables
    const mongodbUri = process.env.MONGODB_URI;
    const jwtSecret = process.env.JWT_SECRET;
    
    if (!mongodbUri) {
      throw new Error('MONGODB_URI environment variable is required');
    }
    
    if (!jwtSecret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    
    // Optional environment variables
    const domainName = process.env.DOMAIN_NAME;
    const certificateArn = process.env.CERTIFICATE_ARN;
    const logLevel = process.env.LOG_LEVEL;
    
    return {
      environment,
      secrets: {
        MONGODB_URI: mongodbUri,
        JWT_SECRET: jwtSecret
      },
      parameters: {
        LOG_LEVEL: logLevel || (environment === 'prod' ? 'info' : 'debug'),
        CORS_ORIGINS: JSON.stringify(
          EnvironmentVariableManager.getEnvironmentConfig(environment).corsOrigins || ['*']
        ),
        ...(domainName && { DOMAIN_NAME: domainName }),
        ...(certificateArn && { CERTIFICATE_ARN: certificateArn })
      },
      direct: {
        NODE_ENV: environment,
        DEPLOYMENT_REGION: process.env.AWS_REGION || 'ap-south-1',
        BUILD_VERSION: process.env.BUILD_VERSION || 'unknown',
        BUILD_TIMESTAMP: new Date().toISOString()
      }
    };
  }
}

/**
 * Utility function to create environment configuration
 * @param environment - Environment name
 * @returns Environment configuration
 */
export function createEnvironmentConfig(environment: string): EnvironmentConfig {
  const envConfig = EnvironmentVariableManager.getEnvironmentConfig(environment);
  
  return {
    environment: environment as 'dev' | 'staging' | 'prod',
    region: process.env.AWS_REGION || 'ap-south-1',
    mongodbUri: process.env.MONGODB_URI || '',
    jwtSecret: process.env.JWT_SECRET || '',
    domainName: process.env.DOMAIN_NAME,
    certificateArn: process.env.CERTIFICATE_ARN,
    logLevel: envConfig.logLevel,
    corsOrigins: envConfig.corsOrigins,
    buildVersion: envConfig.buildVersion,
    buildTimestamp: envConfig.buildTimestamp
  };
}

/**
 * Simplified validation for environment configuration
 * @param config - Configuration to validate
 * @throws Error if validation fails
 */
export function validateEnvironmentConfig(config: EnvironmentConfig): void {
  // Validate required fields
  if (!config.mongodbUri) {
    throw new Error('MongoDB URI is required');
  }
  
  if (!config.jwtSecret) {
    throw new Error('JWT Secret is required');
  }
  
  if (!config.environment || !['dev', 'staging', 'prod'].includes(config.environment)) {
    throw new Error('Valid environment (dev, staging, prod) is required');
  }
  
  // Skip validation for CDK tokens (they will be resolved at deployment time)
  if (typeof config.mongodbUri === 'string' && !config.mongodbUri.includes('${Token[')) {
    if (!config.mongodbUri.startsWith('mongodb://') && !config.mongodbUri.startsWith('mongodb+srv://')) {
      throw new Error('MongoDB URI must start with mongodb:// or mongodb+srv://');
    }
  }
  
  if (typeof config.jwtSecret === 'string' && !config.jwtSecret.includes('${Token[')) {
    if (config.jwtSecret.length < 32) {
      throw new Error('JWT Secret must be at least 32 characters long');
    }
  }
}