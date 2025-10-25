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
    mongodbUri: string;
    jwtSecret: string;
    domainName?: string;
    certificateArn?: string;
    logLevel?: string;
    corsOrigins?: string[];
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
export declare class EnvironmentVariableManager extends Construct {
    /** Parameter Store parameters created by this construct */
    readonly parameters: Record<string, ssm.StringParameter>;
    /** Secrets Manager secrets created by this construct */
    readonly secrets: Record<string, secretsmanager.Secret>;
    /** Direct environment variables (not stored in AWS) */
    readonly directVariables: Record<string, string>;
    /** All environment variables combined for Lambda function */
    readonly allEnvironmentVariables: Record<string, string>;
    private readonly environment;
    private readonly stackName;
    constructor(scope: Construct, id: string, config: EnvironmentVariableConfig & {
        environment: string;
    });
    /**
     * Creates parameters in AWS Systems Manager Parameter Store
     * @param parameters - Parameters to create
     */
    private createParameters;
    /**
     * Creates secrets in AWS Secrets Manager
     * @param secrets - Secrets to create
     */
    private createSecrets;
    /**
     * Combines all environment variables into a single object
     */
    private combineEnvironmentVariables;
    /**
     * Gets the parameter name with environment prefix
     * @param key - Parameter key
     * @returns Full parameter name
     */
    private getParameterName;
    /**
     * Gets the secret name with environment prefix
     * @param key - Secret key
     * @returns Full secret name
     */
    private getSecretName;
    /**
     * Grants read access to all parameters and secrets to a principal
     * @param grantee - The principal to grant access to
     */
    grantReadAccess(grantee: cdk.aws_iam.IGrantable): void;
    /**
     * Gets environment variables for Lambda function
     * @param additionalVars - Additional environment variables to include
     * @returns Environment variables object
     */
    getEnvironmentVariables(additionalVars?: Record<string, string>): Record<string, string>;
    /**
     * Creates a parameter if it doesn't exist
     * @param key - Parameter key
     * @param value - Parameter value
     * @param description - Parameter description
     */
    addParameter(key: string, value: string, description?: string): ssm.StringParameter;
    /**
     * Creates a secret if it doesn't exist
     * @param key - Secret key
     * @param value - Secret value
     * @param description - Secret description
     */
    addSecret(key: string, value: string, description?: string): secretsmanager.Secret;
    /**
     * Validates that required environment variables are present
     * @param requiredVars - Array of required variable names
     * @throws Error if required variables are missing
     */
    validateRequiredVariables(requiredVars: string[]): void;
    /**
     * Gets configuration for a specific environment
     * @param environment - Environment name
     * @returns Environment configuration
     */
    static getEnvironmentConfig(environment: string): Partial<EnvironmentConfig>;
    /**
     * Creates environment-specific configuration from environment variables
     * @param environment - Environment name
     * @returns Environment configuration
     */
    static createFromEnvironment(environment: string): EnvironmentVariableConfig & {
        environment: string;
    };
}
/**
 * Utility function to create environment configuration
 * @param environment - Environment name
 * @returns Environment configuration
 */
export declare function createEnvironmentConfig(environment: string): EnvironmentConfig;
/**
 * Simplified validation for environment configuration
 * @param config - Configuration to validate
 * @throws Error if validation fails
 */
export declare function validateEnvironmentConfig(config: EnvironmentConfig): void;
