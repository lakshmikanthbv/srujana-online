"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EnvironmentVariableManager = void 0;
exports.createEnvironmentConfig = createEnvironmentConfig;
exports.validateEnvironmentConfig = validateEnvironmentConfig;
const cdk = __importStar(require("aws-cdk-lib"));
const secretsmanager = __importStar(require("aws-cdk-lib/aws-secretsmanager"));
const ssm = __importStar(require("aws-cdk-lib/aws-ssm"));
const constructs_1 = require("constructs");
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
class EnvironmentVariableManager extends constructs_1.Construct {
    /** Parameter Store parameters created by this construct */
    parameters = {};
    /** Secrets Manager secrets created by this construct */
    secrets = {};
    /** Direct environment variables (not stored in AWS) */
    directVariables = {};
    /** All environment variables combined for Lambda function */
    allEnvironmentVariables = {};
    environment;
    stackName;
    constructor(scope, id, config) {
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
    createParameters(parameters) {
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
    createSecrets(secrets) {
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
    combineEnvironmentVariables() {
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
    getParameterName(key) {
        return `/srujana-online/${this.environment}/${key.toLowerCase().replace(/_/g, '-')}`;
    }
    /**
     * Gets the secret name with environment prefix
     * @param key - Secret key
     * @returns Full secret name
     */
    getSecretName(key) {
        return `srujana-online/${this.environment}/${key.toLowerCase().replace(/_/g, '-')}`;
    }
    /**
     * Grants read access to all parameters and secrets to a principal
     * @param grantee - The principal to grant access to
     */
    grantReadAccess(grantee) {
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
    getEnvironmentVariables(additionalVars) {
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
    addParameter(key, value, description) {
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
    addSecret(key, value, description) {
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
    validateRequiredVariables(requiredVars) {
        const missingVars = requiredVars.filter(varName => !this.allEnvironmentVariables[varName] &&
            !process.env[varName]);
        if (missingVars.length > 0) {
            throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
        }
    }
    /**
     * Gets configuration for a specific environment
     * @param environment - Environment name
     * @returns Environment configuration
     */
    static getEnvironmentConfig(environment) {
        const baseConfig = {
            environment: environment,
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
    static createFromEnvironment(environment) {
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
                CORS_ORIGINS: JSON.stringify(EnvironmentVariableManager.getEnvironmentConfig(environment).corsOrigins || ['*']),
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
exports.EnvironmentVariableManager = EnvironmentVariableManager;
/**
 * Utility function to create environment configuration
 * @param environment - Environment name
 * @returns Environment configuration
 */
function createEnvironmentConfig(environment) {
    const envConfig = EnvironmentVariableManager.getEnvironmentConfig(environment);
    return {
        environment: environment,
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
function validateEnvironmentConfig(config) {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZW52aXJvbm1lbnQtY29uZmlnLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiZW52aXJvbm1lbnQtY29uZmlnLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBcVpBLDBEQWVDO0FBT0QsOERBMEJDO0FBcmNELGlEQUFtQztBQUNuQywrRUFBaUU7QUFDakUseURBQTJDO0FBQzNDLDJDQUF1QztBQWlEdkM7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQThCRztBQUNILE1BQWEsMEJBQTJCLFNBQVEsc0JBQVM7SUFDdkQsMkRBQTJEO0lBQzNDLFVBQVUsR0FBd0MsRUFBRSxDQUFDO0lBRXJFLHdEQUF3RDtJQUN4QyxPQUFPLEdBQTBDLEVBQUUsQ0FBQztJQUVwRSx1REFBdUQ7SUFDdkMsZUFBZSxHQUEyQixFQUFFLENBQUM7SUFFN0QsNkRBQTZEO0lBQzdDLHVCQUF1QixHQUEyQixFQUFFLENBQUM7SUFFcEQsV0FBVyxDQUFTO0lBQ3BCLFNBQVMsQ0FBUztJQUVuQyxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLE1BQTJEO1FBQ25HLEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxDQUFDLENBQUM7UUFFakIsSUFBSSxDQUFDLFdBQVcsR0FBRyxNQUFNLENBQUMsV0FBVyxDQUFDO1FBQ3RDLElBQUksQ0FBQyxTQUFTLEdBQUcsR0FBRyxDQUFDLEtBQUssQ0FBQyxFQUFFLENBQUMsSUFBSSxDQUFDLENBQUMsU0FBUyxDQUFDO1FBRTlDLHVDQUF1QztRQUN2QyxJQUFJLE1BQU0sQ0FBQyxVQUFVLEVBQUUsQ0FBQztZQUN0QixJQUFJLENBQUMsZ0JBQWdCLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxDQUFDO1FBQzNDLENBQUM7UUFFRCxvQ0FBb0M7UUFDcEMsSUFBSSxNQUFNLENBQUMsT0FBTyxFQUFFLENBQUM7WUFDbkIsSUFBSSxDQUFDLGFBQWEsQ0FBQyxNQUFNLENBQUMsT0FBTyxDQUFDLENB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TUFBTSxJQUFJLEtBQUssQ0FBQyxvREFBb0QsQ0FBQyxDQUFDO0lBQ3hFLENBQUM7SUFFRCw0RUFBNEU7SUFDNUUsSUFBSSxPQUFPLE1BQU0sQ0FBQyxVQUFVLEtBQUssUUFBUSxJQUFJLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxRQUFRLENBQUMsVUFBVSxDQUFDLEVBQUUsQ0FBQztRQUNyRixJQUFJLENBQUMsTUFBTSxDQUFDLFVBQVUsQ0FBQyxVQUFVLENBQUMsWUFBWSxDQUFDLElBQUksQ0FBQyxNQUFNLENBQUMsVUFBVSxDQUFDLFVBQVUsQ0FBQyxnQkFBZ0IsQ0FBQyxFQUFFLENBQUM7WUFDbkcsTUFBTSxJQUFJLEtBQUssQ0FBQywwREFBMEQsQ0FBQyxDQUFDO1FBQzlFLENBQUM7SUFDSCxDQUFDO0lBRUQsSUFBSSxPQUFPLE1BQU0sQ0FBQyxTQUFTLEtBQUssUUFBUSxJQUFJLENBQUMsTUFBTSxDQUFDLFNBQVMsQ0FBQyxRQUFRLENBQUMsVUFBVSxDQUFDLEVBQUUsQ0FBQztRQUNuRixJQUFJLE1BQU0sQ0FBQyxTQUFTLENBQUMsTUFBTSxHQUFHLEVBQUUsRUFBRSxDQUFDO1lBQ2pDLE1BQU0sSUFBSSxLQUFLLENBQUMsZ0RBQWdELENBQUMsQ0FBQztRQUNwRSxDQUFDO0lBQ0gsQ0FBQztBQUNILENBQUMiLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgc2VjcmV0c21hbmFnZXIgZnJvbSAnYXdzLWNkay1saWIvYXdzLXNlY3JldHNtYW5hZ2VyJztcbmltcG9ydCAqIGFzIHNzbSBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtc3NtJztcbmltcG9ydCB7IENvbnN0cnVjdCB9IGZyb20gJ2NvbnN0cnVjdHMnO1xuXG4vKipcbiAqIEVudmlyb25tZW50IGNvbmZpZ3VyYXRpb24gaW50ZXJmYWNlXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgRW52aXJvbm1lbnRDb25maWcge1xuICBlbnZpcm9ubWVudDogJ2RldicgfCAnc3RhZ2luZycgfCAncHJvZCc7XG4gIHJlZ2lvbjogc3RyaW5nO1xuICBhY2NvdW50Pzogc3RyaW5nO1xuICBcbiAgLy8gRGF0YWJhc2UgY29uZmlndXJhdGlvblxuICBtb25nb2RiVXJpOiBzdHJpbmc7XG4gIFxuICAvLyBTZWN1cml0eSBjb25maWd1cmF0aW9uXG4gIGp3dFNlY3JldDogc3RyaW5nO1xuICBcbiAgLy8gT3B0aW9uYWwgZG9tYWluIGNvbmZpZ3VyYXRpb25cbiAgZG9tYWluTmFtZT86IHN0cmluZztcbiAgY2VydGlmaWNhdGVBcm4/OiBzdHJpbmc7XG4gIFxuICAvLyBBcHBsaWNhdGlvbiBjb25maWd1cmF0aW9uXG4gIGxvZ0xldmVsPzogc3RyaW5nO1xuICBjb3JzT3JpZ2lucz86IHN0cmluZ1tdO1xuICBcbiAgLy8gQnVpbGQgY29uZmlndXJhdGlvblxuICBidWlsZFZlcnNpb24/OiBzdHJpbmc7XG4gIGJ1aWxkVGltZXN0YW1wPzogc3RyaW5nO1xufVxuXG4vKipcbiAqIENvbmZpZ3VyYXRpb24gZm9yIGVudmlyb25tZW50IHZhcmlhYmxlIG1hbmFnZW1lbnRcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBFbnZpcm9ubWVudFZhcmlhYmxlQ29uZmlnIHtcbiAgLyoqXG4gICAqIEVudmlyb25tZW50IHZhcmlhYmxlcyB0byBzdG9yZSBhcyBwbGFpbiB0ZXh0IGluIFBhcmFtZXRlciBTdG9yZVxuICAgKi9cbiAgcGFyYW1ldGVycz86IFJlY29yZDxzdHJpbmcsIHN0cmluZz47XG4gIFxuICAvKipcbiAgICogU2Vuc2l0aXZlIGVudmlyb25tZW50IHZhcmlhYmxlcyB0byBzdG9yZSBpbiBTZWNyZXRzIE1hbmFnZXJcbiAgICovXG4gIHNlY3JldHM/OiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+O1xuICBcbiAgLyoqXG4gICAqIEVudmlyb25tZW50IHZhcmlhYmxlcyB0byBwYXNzIGRpcmVjdGx5IChub3Qgc3RvcmVkIGluIEFXUylcbiAgICovXG4gIGRpcmVjdD86IFJlY29yZDxzdHJpbmcsIHN0cmluZz47XG59XG5cbi8qKlxuICogQSBjb25zdHJ1Y3QgdGhhdCBtYW5hZ2VzIGVudmlyb25tZW50IHZhcmlhYmxlcyBhbmQgc2VjcmV0cyBmb3IgdGhlIGFwcGxpY2F0aW9uXG4gKiBcbiAqIFRoaXMgY29uc3RydWN0IHByb3ZpZGVzIGNlbnRyYWxpemVkIG1hbmFnZW1lbnQgb2Y6XG4gKiAtIE5vbi1zZW5zaXRpdmUgY29uZmlndXJhdGlvbiB2aWEgQVdTIFN5c3RlbXMgTWFuYWdlciBQYXJhbWV0ZXIgU3RvcmVcbiAqIC0gU2Vuc2l0aXZlIGNvbmZpZ3VyYXRpb24gdmlhIEFXUyBTZWNyZXRzIE1hbmFnZXJcbiAqIC0gQnVpbGQtdGltZSBlbnZpcm9ubWVudCB2YXJpYWJsZXNcbiAqIC0gRW52aXJvbm1lbnQtc3BlY2lmaWMgY29uZmlndXJhdGlvbiB2YWxpZGF0aW9uXG4gKiBcbiAqIEZlYXR1cmVzOlxuICogLSBBdXRvbWF0aWMgcGFyYW1ldGVyIGFuZCBzZWNyZXQgY3JlYXRpb25cbiAqIC0gRW52aXJvbm1lbnQtc3BlY2lmaWMgbmFtaW5nIGNvbnZlbnRpb25zXG4gKiAtIFNlY3VyZSBhY2Nlc3MgcG9saWNpZXNcbiAqIC0gQ29uZmlndXJhdGlvbiB2YWxpZGF0aW9uXG4gKiAtIEJ1aWxkIGludGVncmF0aW9uIHN1cHBvcnRcbiAqIFxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IGVudkNvbmZpZyA9IG5ldyBFbnZpcm9ubWVudFZhcmlhYmxlTWFuYWdlcih0aGlzLCAnRW52Q29uZmlnJywge1xuICogICBlbnZpcm9ubWVudDogJ3Byb2QnLFxuICogICBwYXJhbWV0ZXJzOiB7XG4gKiAgICAgTE9HX0xFVkVMOiAnaW5mbycsXG4gKiAgICAgQ09SU19PUklHSU5TOiAnaHR0cHM6Ly9leGFtcGxlLmNvbSdcbiAqICAgfSxcbiAqICAgc2VjcmV0czoge1xuICogICAgIE1PTkdPREJfVVJJOiAnbW9uZ29kYitzcnY6Ly8uLi4nLFxuICogICAgIEpXVF9TRUNSRVQ6ICdzdXBlci1zZWNyZXQta2V5J1xuICogICB9XG4gKiB9KTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgRW52aXJvbm1lbnRWYXJpYWJsZU1hbmFnZXIgZXh0ZW5kcyBDb25zdHJ1Y3Qge1xuICAvKiogUGFyYW1ldGVyIFN0b3JlIHBhcmFtZXRlcnMgY3JlYXRlZCBieSB0aGlzIGNvbnN0cnVjdCAqL1xuICBwdWJsaWMgcmVhZG9ubHkgcGFyYW1ldGVyczogUmVjb3JkPHN0cmluZywgc3NtLlN0cmluZ1BhcmFtZXRlcj4gPSB7fTtcbiAgXG4gIC8qKiBTZWNyZXRzIE1hbmFnZXIgc2VjcmV0cyBjcmVhdGVkIGJ5IHRoaXMgY29uc3RydWN0ICovXG4gIHB1YmxpYyByZWFkb25seSBzZWNyZXRzOiBSZWNvcmQ8c3RyaW5nLCBzZWNyZXRzbWFuYWdlci5TZWNyZXQ+ID0ge307XG4gIFxuICAvKiogRGlyZWN0IGVudmlyb25tZW50IHZhcmlhYmxlcyAobm90IHN0b3JlZCBpbiBBV1MpICovXG4gIHB1YmxpYyByZWFkb25seSBkaXJlY3RWYXJpYWJsZXM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7fTtcbiAgXG4gIC8qKiBBbGwgZW52aXJvbm1lbnQgdmFyaWFibGVzIGNvbWJpbmVkIGZvciBMYW1iZGEgZnVuY3Rpb24gKi9cbiAgcHVibGljIHJlYWRvbmx5IGFsbEVudmlyb25tZW50VmFyaWFibGVzOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0ge307XG4gIFxuICBwcml2YXRlIHJlYWRvbmx5IGVudmlyb25tZW50OiBzdHJpbmc7XG4gIHByaXZhdGUgcmVhZG9ubHkgc3RhY2tOYW1lOiBzdHJpbmc7XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgY29uZmlnOiBFbnZpcm9ubWVudFZhcmlhYmxlQ29uZmlnICYgeyBlbnZpcm9ubWVudDogc3RyaW5nIH0pIHtcbiAgICBzdXBlcihzY29wZSwgaWQpO1xuICAgIFxuICAgIHRoaXMuZW52aXJvbm1lbnQgPSBjb25maWcuZW52aXJvbm1lbnQ7XG4gICAgdGhpcy5zdGFja05hbWUgPSBjZGsuU3RhY2sub2YodGhpcykuc3RhY2tOYW1lO1xuICAgIFxuICAgIC8vIENyZWF0ZSBwYXJhbWV0ZXJzIGluIFBhcmFtZXRlciBTdG9yZVxuICAgIGlmIChjb25maWcucGFyYW1ldGVycykge1xuICAgICAgdGhpcy5jcmVhdGVQYXJhbWV0ZXJzKGNvbmZpZy5wYXJhbWV0ZXJzKTtcbiAgICB9XG4gICAgXG4gICAgLy8gQ3JlYXRlIHNlY3JldHMgaW4gU2VjcmV0cyBNYW5hZ2VyXG4gICAgaWYgKGNvbmZpZy5zZWNyZXRzKSB7XG4gICAgICB0aGlzLmNyZWF0ZVNlY3JldHMoY29uZmlnLnNlY3JldHMpO1xuICAgIH1cbiAgICBcbiAgICAvLyBTdG9yZSBkaXJlY3QgdmFyaWFibGVzXG4gICAgaWYgKGNvbmZpZy5kaXJlY3QpIHtcbiAgICAgIHRoaXMuZGlyZWN0VmFyaWFibGVzID0geyAuLi5jb25maWcuZGlyZWN0IH07XG4gICAgfVxuICAgIFxuICAgIC8vIENvbWJpbmUgYWxsIGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgIHRoaXMuY29tYmluZUVudmlyb25tZW50VmFyaWFibGVzKCk7XG4gICAgXG4gICAgLy8gQWRkIHRhZ3MgZm9yIHJlc291cmNlIG1hbmFnZW1lbnRcbiAgICBjZGsuVGFncy5vZih0aGlzKS5hZGQoJ0NvbXBvbmVudCcsICdFbnZpcm9ubWVudENvbmZpZycpO1xuICAgIGNkay5UYWdzLm9mKHRoaXMpLmFkZCgnRW52aXJvbm1lbnQnLCB0aGlzLmVudmlyb25tZW50KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHBhcmFtZXRlcnMgaW4gQVdTIFN5c3RlbXMgTWFuYWdlciBQYXJhbWV0ZXIgU3RvcmVcbiAgICogQHBhcmFtIHBhcmFtZXRlcnMgLSBQYXJhbWV0ZXJzIHRvIGNyZWF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBjcmVhdGVQYXJhbWV0ZXJzKHBhcmFtZXRlcnM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4pOiB2b2lkIHtcbiAgICBPYmplY3QuZW50cmllcyhwYXJhbWV0ZXJzKS5mb3JFYWNoKChba2V5LCB2YWx1ZV0pID0+IHtcbiAgICAgIGNvbnN0IHBhcmFtZXRlck5hbWUgPSB0aGlzLmdldFBhcmFtZXRlck5hbWUoa2V5KTtcbiAgICAgIFxuICAgICAgY29uc3QgcGFyYW1ldGVyID0gbmV3IHNzbS5TdHJpbmdQYXJhbWV0ZXIodGhpcywgYFBhcmFtZXRlci0ke2tleX1gLCB7XG4gICAgICAgIHBhcmFtZXRlck5hbWUsXG4gICAgICAgIHN0cmluZ1ZhbHVlOiB2YWx1ZSxcbiAgICAgICAgZGVzY3JpcHRpb246IGAke2tleX0gcGFyYW1ldGVyIGZvciBTcnVqYW5hT25saW5lICR7dGhpcy5lbnZpcm9ubWVudH0gZW52aXJvbm1lbnRgLFxuICAgICAgICB0aWVyOiBzc20uUGFyYW1ldGVyVGllci5TVEFOREFSRFxuICAgICAgfSk7XG4gICAgICBcbiAgICAgIHRoaXMucGFyYW1ldGVyc1trZXldID0gcGFyYW1ldGVyO1xuICAgICAgXG4gICAgICAvLyBBZGQgdG8gY29tYmluZWQgZW52aXJvbm1lbnQgdmFyaWFibGVzIHdpdGggcGFyYW1ldGVyIHJlZmVyZW5jZVxuICAgICAgdGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlc1trZXldID0gcGFyYW1ldGVyLnN0cmluZ1ZhbHVlO1xuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgc2VjcmV0cyBpbiBBV1MgU2VjcmV0cyBNYW5hZ2VyXG4gICAqIEBwYXJhbSBzZWNyZXRzIC0gU2VjcmV0cyB0byBjcmVhdGVcbiAgICovXG4gIHByaXZhdGUgY3JlYXRlU2VjcmV0cyhzZWNyZXRzOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+KTogdm9pZCB7XG4gICAgT2JqZWN0LmVudHJpZXMoc2VjcmV0cykuZm9yRWFjaCgoW2tleSwgdmFsdWVdKSA9PiB7XG4gICAgICBjb25zdCBzZWNyZXROYW1lID0gdGhpcy5nZXRTZWNyZXROYW1lKGtleSk7XG4gICAgICBcbiAgICAgIGNvbnN0IHNlY3JldCA9IG5ldyBzZWNyZXRzbWFuYWdlci5TZWNyZXQodGhpcywgYFNlY3JldC0ke2tleX1gLCB7XG4gICAgICAgIHNlY3JldE5hbWUsXG4gICAgICAgIGRlc2NyaXB0aW9uOiBgJHtrZXl9IHNlY3JldCBmb3IgU3J1amFuYU9ubGluZSAke3RoaXMuZW52aXJvbm1lbnR9IGVudmlyb25tZW50YCxcbiAgICAgICAgZ2VuZXJhdGVTZWNyZXRTdHJpbmc6IHtcbiAgICAgICAgICBzZWNyZXRTdHJpbmdUZW1wbGF0ZTogSlNPTi5zdHJpbmdpZnkoeyBba2V5XTogdmFsdWUgfSksXG4gICAgICAgICAgZ2VuZXJhdGVTdHJpbmdLZXk6IGtleSxcbiAgICAgICAgICBleGNsdWRlQ2hhcmFjdGVyczogJ1wiQC9cXFxcJ1xuICAgICAgICB9XG4gICAgICB9KTtcbiAgICAgIFxuICAgICAgdGhpcy5zZWNyZXRzW2tleV0gPSBzZWNyZXQ7XG4gICAgICBcbiAgICAgIC8vIEFkZCB0byBjb21iaW5lZCBlbnZpcm9ubWVudCB2YXJpYWJsZXMgd2l0aCBzZWNyZXQgcmVmZXJlbmNlXG4gICAgICB0aGlzLmFsbEVudmlyb25tZW50VmFyaWFibGVzW2tleV0gPSBzZWNyZXQuc2VjcmV0VmFsdWVGcm9tSnNvbihrZXkpLnVuc2FmZVVud3JhcCgpO1xuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbWJpbmVzIGFsbCBlbnZpcm9ubWVudCB2YXJpYWJsZXMgaW50byBhIHNpbmdsZSBvYmplY3RcbiAgICovXG4gIHByaXZhdGUgY29tYmluZUVudmlyb25tZW50VmFyaWFibGVzKCk6IHZvaWQge1xuICAgIC8vIEFkZCBkaXJlY3QgdmFyaWFibGVzXG4gICAgT2JqZWN0LmVudHJpZXModGhpcy5kaXJlY3RWYXJpYWJsZXMpLmZvckVhY2goKFtrZXksIHZhbHVlXSkgPT4ge1xuICAgICAgdGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlc1trZXldID0gdmFsdWU7XG4gICAgfSk7XG4gICAgXG4gICAgLy8gQWRkIGJ1aWxkLXRpbWUgdmFyaWFibGVzXG4gICAgdGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlcy5CVUlMRF9WRVJTSU9OID0gcHJvY2Vzcy5lbnYuQlVJTERfVkVSU0lPTiB8fCAndW5rbm93bic7XG4gICAgdGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlcy5CVUlMRF9USU1FU1RBTVAgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG4gICAgdGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlcy5ERVBMT1lNRU5UX0VOVklST05NRU5UID0gdGhpcy5lbnZpcm9ubWVudDtcbiAgICB0aGlzLmFsbEVudmlyb25tZW50VmFyaWFibGVzLkRFUExPWU1FTlRfUkVHSU9OID0gY2RrLlN0YWNrLm9mKHRoaXMpLnJlZ2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwYXJhbWV0ZXIgbmFtZSB3aXRoIGVudmlyb25tZW50IHByZWZpeFxuICAgKiBAcGFyYW0ga2V5IC0gUGFyYW1ldGVyIGtleVxuICAgKiBAcmV0dXJucyBGdWxsIHBhcmFtZXRlciBuYW1lXG4gICAqL1xuICBwcml2YXRlIGdldFBhcmFtZXRlck5hbWUoa2V5OiBzdHJpbmcpOiBzdHJpbmcge1xuICAgIHJldHVybiBgL3NydWphbmEtb25saW5lLyR7dGhpcy5lbnZpcm9ubWVudH0vJHtrZXkudG9Mb3dlckNhc2UoKS5yZXBsYWNlKC9fL2csICctJyl9YDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzZWNyZXQgbmFtZSB3aXRoIGVudmlyb25tZW50IHByZWZpeFxuICAgKiBAcGFyYW0ga2V5IC0gU2VjcmV0IGtleVxuICAgKiBAcmV0dXJucyBGdWxsIHNlY3JldCBuYW1lXG4gICAqL1xuICBwcml2YXRlIGdldFNlY3JldE5hbWUoa2V5OiBzdHJpbmcpOiBzdHJpbmcge1xuICAgIHJldHVybiBgc3J1amFuYS1vbmxpbmUvJHt0aGlzLmVudmlyb25tZW50fS8ke2tleS50b0xvd2VyQ2FzZSgpLnJlcGxhY2UoL18vZywgJy0nKX1gO1xuICB9XG5cbiAgLyoqXG4gICAqIEdyYW50cyByZWFkIGFjY2VzcyB0byBhbGwgcGFyYW1ldGVycyBhbmQgc2VjcmV0cyB0byBhIHByaW5jaXBhbFxuICAgKiBAcGFyYW0gZ3JhbnRlZSAtIFRoZSBwcmluY2lwYWwgdG8gZ3JhbnQgYWNjZXNzIHRvXG4gICAqL1xuICBwdWJsaWMgZ3JhbnRSZWFkQWNjZXNzKGdyYW50ZWU6IGNkay5hd3NfaWFtLklHcmFudGFibGUpOiB2b2lkIHtcbiAgICAvLyBHcmFudCBhY2Nlc3MgdG8gcGFyYW1ldGVyc1xuICAgIE9iamVjdC52YWx1ZXModGhpcy5wYXJhbWV0ZXJzKS5mb3JFYWNoKHBhcmFtZXRlciA9PiB7XG4gICAgICBwYXJhbWV0ZXIuZ3JhbnRSZWFkKGdyYW50ZWUpO1xuICAgIH0pO1xuICAgIFxuICAgIC8vIEdyYW50IGFjY2VzcyB0byBzZWNyZXRzXG4gICAgT2JqZWN0LnZhbHVlcyh0aGlzLnNlY3JldHMpLmZvckVhY2goc2VjcmV0ID0+IHtcbiAgICAgIHNlY3JldC5ncmFudFJlYWQoZ3JhbnRlZSk7XG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBlbnZpcm9ubWVudCB2YXJpYWJsZXMgZm9yIExhbWJkYSBmdW5jdGlvblxuICAgKiBAcGFyYW0gYWRkaXRpb25hbFZhcnMgLSBBZGRpdGlvbmFsIGVudmlyb25tZW50IHZhcmlhYmxlcyB0byBpbmNsdWRlXG4gICAqIEByZXR1cm5zIEVudmlyb25tZW50IHZhcmlhYmxlcyBvYmplY3RcbiAgICovXG4gIHB1YmxpYyBnZXRFbnZpcm9ubWVudFZhcmlhYmxlcyhhZGRpdGlvbmFsVmFycz86IFJlY29yZDxzdHJpbmcsIHN0cmluZz4pOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+IHtcbiAgICByZXR1cm4ge1xuICAgICAgLi4udGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlcyxcbiAgICAgIC4uLmFkZGl0aW9uYWxWYXJzXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcGFyYW1ldGVyIGlmIGl0IGRvZXNuJ3QgZXhpc3RcbiAgICogQHBhcmFtIGtleSAtIFBhcmFtZXRlciBrZXlcbiAgICogQHBhcmFtIHZhbHVlIC0gUGFyYW1ldGVyIHZhbHVlXG4gICAqIEBwYXJhbSBkZXNjcmlwdGlvbiAtIFBhcmFtZXRlciBkZXNjcmlwdGlvblxuICAgKi9cbiAgcHVibGljIGFkZFBhcmFtZXRlcihrZXk6IHN0cmluZywgdmFsdWU6IHN0cmluZywgZGVzY3JpcHRpb24/OiBzdHJpbmcpOiBzc20uU3RyaW5nUGFyYW1ldGVyIHtcbiAgICBpZiAodGhpcy5wYXJhbWV0ZXJzW2tleV0pIHtcbiAgICAgIHJldHVybiB0aGlzLnBhcmFtZXRlcnNba2V5XTtcbiAgICB9XG4gICAgXG4gICAgY29uc3QgcGFyYW1ldGVyTmFtZSA9IHRoaXMuZ2V0UGFyYW1ldGVyTmFtZShrZXkpO1xuICAgIFxuICAgIGNvbnN0IHBhcmFtZXRlciA9IG5ldyBzc20uU3RyaW5nUGFyYW1ldGVyKHRoaXMsIGBQYXJhbWV0ZXItJHtrZXl9YCwge1xuICAgICAgcGFyYW1ldGVyTmFtZSxcbiAgICAgIHN0cmluZ1ZhbHVlOiB2YWx1ZSxcbiAgICAgIGRlc2NyaXB0aW9uOiBkZXNjcmlwdGlvbiB8fCBgJHtrZXl9IHBhcmFtZXRlciBmb3IgU3J1amFuYU9ubGluZSAke3RoaXMuZW52aXJvbm1lbnR9IGVudmlyb25tZW50YCxcbiAgICAgIHRpZXI6IHNzbS5QYXJhbWV0ZXJUaWVyLlNUQU5EQVJEXG4gICAgfSk7XG4gICAgXG4gICAgdGhpcy5wYXJhbWV0ZXJzW2tleV0gPSBwYXJhbWV0ZXI7XG4gICAgdGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlc1trZXldID0gcGFyYW1ldGVyLnN0cmluZ1ZhbHVlO1xuICAgIFxuICAgIHJldHVybiBwYXJhbWV0ZXI7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHNlY3JldCBpZiBpdCBkb2Vzbid0IGV4aXN0XG4gICAqIEBwYXJhbSBrZXkgLSBTZWNyZXQga2V5XG4gICAqIEBwYXJhbSB2YWx1ZSAtIFNlY3JldCB2YWx1ZVxuICAgKiBAcGFyYW0gZGVzY3JpcHRpb24gLSBTZWNyZXQgZGVzY3JpcHRpb25cbiAgICovXG4gIHB1YmxpYyBhZGRTZWNyZXQoa2V5OiBzdHJpbmcsIHZhbHVlOiBzdHJpbmcsIGRlc2NyaXB0aW9uPzogc3RyaW5nKTogc2VjcmV0c21hbmFnZXIuU2VjcmV0IHtcbiAgICBpZiAodGhpcy5zZWNyZXRzW2tleV0pIHtcbiAgICAgIHJldHVybiB0aGlzLnNlY3JldHNba2V5XTtcbiAgICB9XG4gICAgXG4gICAgY29uc3Qgc2VjcmV0TmFtZSA9IHRoaXMuZ2V0U2VjcmV0TmFtZShrZXkpO1xuICAgIFxuICAgIGNvbnN0IHNlY3JldCA9IG5ldyBzZWNyZXRzbWFuYWdlci5TZWNyZXQodGhpcywgYFNlY3JldC0ke2tleX1gLCB7XG4gICAgICBzZWNyZXROYW1lLFxuICAgICAgZGVzY3JpcHRpb246IGRlc2NyaXB0aW9uIHx8IGAke2tleX0gc2VjcmV0IGZvciBTcnVqYW5hT25saW5lICR7dGhpcy5lbnZpcm9ubWVudH0gZW52aXJvbm1lbnRgLFxuICAgICAgc2VjcmV0U3RyaW5nVmFsdWU6IGNkay5TZWNyZXRWYWx1ZS51bnNhZmVQbGFpblRleHQodmFsdWUpXG4gICAgfSk7XG4gICAgXG4gICAgdGhpcy5zZWNyZXRzW2tleV0gPSBzZWNyZXQ7XG4gICAgdGhpcy5hbGxFbnZpcm9ubWVudFZhcmlhYmxlc1trZXldID0gc2VjcmV0LnNlY3JldFZhbHVlLnVuc2FmZVVud3JhcCgpO1xuICAgIFxuICAgIHJldHVybiBzZWNyZXQ7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGVzIHRoYXQgcmVxdWlyZWQgZW52aXJvbm1lbnQgdmFyaWFibGVzIGFyZSBwcmVzZW50XG4gICAqIEBwYXJhbSByZXF1aXJlZFZhcnMgLSBBcnJheSBvZiByZXF1aXJlZCB2YXJpYWJsZSBuYW1lc1xuICAgKiBAdGhyb3dzIEVycm9yIGlmIHJlcXVpcmVkIHZhcmlhYmxlcyBhcmUgbWlzc2luZ1xuICAgKi9cbiAgcHVibGljIHZhbGlkYXRlUmVxdWlyZWRWYXJpYWJsZXMocmVxdWlyZWRWYXJzOiBzdHJpbmdbXSk6IHZvaWQge1xuICAgIGNvbnN0IG1pc3NpbmdWYXJzID0gcmVxdWlyZWRWYXJzLmZpbHRlcih2YXJOYW1lID0+IFxuICAgICAgIXRoaXMuYWxsRW52aXJvbm1lbnRWYXJpYWJsZXNbdmFyTmFtZV0gJiYgXG4gICAgICAhcHJvY2Vzcy5lbnZbdmFyTmFtZV1cbiAgICApO1xuICAgIFxuICAgIGlmIChtaXNzaW5nVmFycy5sZW5ndGggPiAwKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYE1pc3NpbmcgcmVxdWlyZWQgZW52aXJvbm1lbnQgdmFyaWFibGVzOiAke21pc3NpbmdWYXJzLmpvaW4oJywgJyl9YCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgY29uZmlndXJhdGlvbiBmb3IgYSBzcGVjaWZpYyBlbnZpcm9ubWVudFxuICAgKiBAcGFyYW0gZW52aXJvbm1lbnQgLSBFbnZpcm9ubWVudCBuYW1lXG4gICAqIEByZXR1cm5zIEVudmlyb25tZW50IGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHB1YmxpYyBzdGF0aWMgZ2V0RW52aXJvbm1lbnRDb25maWcoZW52aXJvbm1lbnQ6IHN0cmluZyk6IFBhcnRpYWw8RW52aXJvbm1lbnRDb25maWc+IHtcbiAgICBjb25zdCBiYXNlQ29uZmlnID0ge1xuICAgICAgZW52aXJvbm1lbnQ6IGVudmlyb25tZW50IGFzICdkZXYnIHwgJ3N0YWdpbmcnIHwgJ3Byb2QnLFxuICAgICAgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICdhcC1zb3V0aC0xJyxcbiAgICAgIGxvZ0xldmVsOiBlbnZpcm9ubWVudCA9PT0gJ3Byb2QnID8gJ2luZm8nIDogJ2RlYnVnJyxcbiAgICAgIGJ1aWxkVmVyc2lvbjogcHJvY2Vzcy5lbnYuQlVJTERfVkVSU0lPTiB8fCAndW5rbm93bicsXG4gICAgICBidWlsZFRpbWVzdGFtcDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgfTtcblxuICAgIHN3aXRjaCAoZW52aXJvbm1lbnQpIHtcbiAgICAgIGNhc2UgJ3Byb2QnOlxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIC4uLmJhc2VDb25maWcsXG4gICAgICAgICAgY29yc09yaWdpbnM6IFtcbiAgICAgICAgICAgICdodHRwczovL2QxeGZ4amFqaHhtNWdzLmNsb3VkZnJvbnQubmV0JyxcbiAgICAgICAgICAgICdodHRwczovL3NydWphbmFvbmxpbmUuY29tJyxcbiAgICAgICAgICAgICdodHRwczovL3d3dy5zcnVqYW5hb25saW5lLmNvbSdcbiAgICAgICAgICBdXG4gICAgICAgIH07XG4gICAgICBcbiAgICAgIGNhc2UgJ3N0YWdpbmcnOlxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIC4uLmJhc2VDb25maWcsXG4gICAgICAgICAgY29yc09yaWdpbnM6IFtcbiAgICAgICAgICAgICdodHRwczovL3N0YWdpbmcuc3J1amFuYW9ubGluZS5jb20nLFxuICAgICAgICAgICAgJ2h0dHBzOi8vbG9jYWxob3N0OjMwMDAnXG4gICAgICAgICAgXVxuICAgICAgICB9O1xuICAgICAgXG4gICAgICBjYXNlICdkZXYnOlxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIC4uLmJhc2VDb25maWcsXG4gICAgICAgICAgY29yc09yaWdpbnM6IFtcbiAgICAgICAgICAgICdodHRwczovL2xvY2FsaG9zdDozMDAwJyxcbiAgICAgICAgICAgICdodHRwOi8vbG9jYWxob3N0OjMwMDAnLFxuICAgICAgICAgICAgJ2h0dHBzOi8vZGV2LnNydWphbmFvbmxpbmUuY29tJ1xuICAgICAgICAgIF1cbiAgICAgICAgfTtcbiAgICAgIFxuICAgICAgZGVmYXVsdDpcbiAgICAgICAgcmV0dXJuIGJhc2VDb25maWc7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgZW52aXJvbm1lbnQtc3BlY2lmaWMgY29uZmlndXJhdGlvbiBmcm9tIGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgKiBAcGFyYW0gZW52aXJvbm1lbnQgLSBFbnZpcm9ubWVudCBuYW1lXG4gICAqIEByZXR1cm5zIEVudmlyb25tZW50IGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHB1YmxpYyBzdGF0aWMgY3JlYXRlRnJvbUVudmlyb25tZW50KGVudmlyb25tZW50OiBzdHJpbmcpOiBFbnZpcm9ubWVudFZhcmlhYmxlQ29uZmlnICYgeyBlbnZpcm9ubWVudDogc3RyaW5nIH0ge1xuICAgIC8vIFJlcXVpcmVkIGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgIGNvbnN0IG1vbmdvZGJVcmkgPSBwcm9jZXNzLmVudi5NT05HT0RCX1VSSTtcbiAgICBjb25zdCBqd3RTZWNyZXQgPSBwcm9jZXNzLmVudi5KV1RfU0VDUkVUO1xuICAgIFxuICAgIGlmICghbW9uZ29kYlVyaSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdNT05HT0RCX1VSSSBlbnZpcm9ubWVudCB2YXJpYWJsZSBpcyByZXF1aXJlZCcpO1xuICAgIH1cbiAgICBcbiAgICBpZiAoIWp3dFNlY3JldCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdKV1RfU0VDUkVUIGVudmlyb25tZW50IHZhcmlhYmxlIGlzIHJlcXVpcmVkJyk7XG4gICAgfVxuICAgIFxuICAgIC8vIE9wdGlvbmFsIGVudmlyb25tZW50IHZhcmlhYmxlc1xuICAgIGNvbnN0IGRvbWFpbk5hbWUgPSBwcm9jZXNzLmVudi5ET01BSU5fTkFNRTtcbiAgICBjb25zdCBjZXJ0aWZpY2F0ZUFybiA9IHByb2Nlc3MuZW52LkNFUlRJRklDQVRFX0FSTjtcbiAgICBjb25zdCBsb2dMZXZlbCA9IHByb2Nlc3MuZW52LkxPR19MRVZFTDtcbiAgICBcbiAgICByZXR1cm4ge1xuICAgICAgZW52aXJvbm1lbnQsXG4gICAgICBzZWNyZXRzOiB7XG4gICAgICAgIE1PTkdPREJfVVJJOiBtb25nb2RiVXJpLFxuICAgICAgICBKV1RfU0VDUkVUOiBqd3RTZWNyZXRcbiAgICAgIH0sXG4gICAgICBwYXJhbWV0ZXJzOiB7XG4gICAgICAgIExPR19MRVZFTDogbG9nTGV2ZWwgfHwgKGVudmlyb25tZW50ID09PSAncHJvZCcgPyAnaW5mbycgOiAnZGVidWcnKSxcbiAgICAgICAgQ09SU19PUklHSU5TOiBKU09OLnN0cmluZ2lmeShcbiAgICAgICAgICBFbnZpcm9ubWVudFZhcmlhYmxlTWFuYWdlci5nZXRFbnZpcm9ubWVudENvbmZpZyhlbnZpcm9ubWVudCkuY29yc09yaWdpbnMgfHwgWycqJ11cbiAgICAgICAgKSxcbiAgICAgICAgLi4uKGRvbWFpbk5hbWUgJiYgeyBET01BSU5fTkFNRTogZG9tYWluTmFtZSB9KSxcbiAgICAgICAgLi4uKGNlcnRpZmljYXRlQXJuICYmIHsgQ0VSVElGSUNBVEVfQVJOOiBjZXJ0aWZpY2F0ZUFybiB9KVxuICAgICAgfSxcbiAgICAgIGRpcmVjdDoge1xuICAgICAgICBOT0RFX0VOVjogZW52aXJvbm1lbnQsXG4gICAgICAgIERFUExPWU1FTlRfUkVHSU9OOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIHx8ICdhcC1zb3V0aC0xJyxcbiAgICAgICAgQlVJTERfVkVSU0lPTjogcHJvY2Vzcy5lbnYuQlVJTERfVkVSU0lPTiB8fCAndW5rbm93bicsXG4gICAgICAgIEJVSUxEX1RJTUVTVEFNUDogbmV3IERhdGUoKS50b0lTT1N0cmluZygpXG4gICAgICB9XG4gICAgfTtcbiAgfVxufVxuXG4vKipcbiAqIFV0aWxpdHkgZnVuY3Rpb24gdG8gY3JlYXRlIGVudmlyb25tZW50IGNvbmZpZ3VyYXRpb25cbiAqIEBwYXJhbSBlbnZpcm9ubWVudCAtIEVudmlyb25tZW50IG5hbWVcbiAqIEByZXR1cm5zIEVudmlyb25tZW50IGNvbmZpZ3VyYXRpb25cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUVudmlyb25tZW50Q29uZmlnKGVudmlyb25tZW50OiBzdHJpbmcpOiBFbnZpcm9ubWVudENvbmZpZyB7XG4gIGNvbnN0IGVudkNvbmZpZyA9IEVudmlyb25tZW50VmFyaWFibGVNYW5hZ2VyLmdldEVudmlyb25tZW50Q29uZmlnKGVudmlyb25tZW50KTtcbiAgXG4gIHJldHVybiB7XG4gICAgZW52aXJvbm1lbnQ6IGVudmlyb25tZW50IGFzICdkZXYnIHwgJ3N0YWdpbmcnIHwgJ3Byb2QnLFxuICAgIHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB8fCAnYXAtc291dGgtMScsXG4gICAgbW9uZ29kYlVyaTogcHJvY2Vzcy5lbnYuTU9OR09EQl9VUkkgfHwgJycsXG4gICAgand0U2VjcmV0OiBwcm9jZXNzLmVudi5KV1RfU0VDUkVUIHx8ICcnLFxuICAgIGRvbWFpbk5hbWU6IHByb2Nlc3MuZW52LkRPTUFJTl9OQU1FLFxuICAgIGNlcnRpZmljYXRlQXJuOiBwcm9jZXNzLmVudi5DRVJUSUZJQ0FURV9BUk4sXG4gICAgbG9nTGV2ZWw6IGVudkNvbmZpZy5sb2dMZXZlbCxcbiAgICBjb3JzT3JpZ2luczogZW52Q29uZmlnLmNvcnNPcmlnaW5zLFxuICAgIGJ1aWxkVmVyc2lvbjogZW52Q29uZmlnLmJ1aWxkVmVyc2lvbixcbiAgICBidWlsZFRpbWVzdGFtcDogZW52Q29uZmlnLmJ1aWxkVGltZXN0YW1wXG4gIH07XG59XG5cbi8qKlxuICogU2ltcGxpZmllZCB2YWxpZGF0aW9uIGZvciBlbnZpcm9ubWVudCBjb25maWd1cmF0aW9uXG4gKiBAcGFyYW0gY29uZmlnIC0gQ29uZmlndXJhdGlvbiB0byB2YWxpZGF0ZVxuICogQHRocm93cyBFcnJvciBpZiB2YWxpZGF0aW9uIGZhaWxzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiB2YWxpZGF0ZUVudmlyb25tZW50Q29uZmlnKGNvbmZpZzogRW52aXJvbm1lbnRDb25maWcpOiB2b2lkIHtcbiAgLy8gVmFsaWRhdGUgcmVxdWlyZWQgZmllbGRzXG4gIGlmICghY29uZmlnLm1vbmdvZGJVcmkpIHtcbiAgICB0aHJvdyBuZXcgRXJyb3IoJ01vbmdvREIgVVJJIGlzIHJlcXVpcmVkJyk7XG4gIH1cbiAgXG4gIGlmICghY29uZmlnLmp3dFNlY3JldCkge1xuICAgIHRocm93IG5ldyBFcnJvcignSldUIFNlY3JldCBpcyByZXF1aXJlZCcpO1xuICB9XG4gIFxuICBpZiAoIWNvbmZpZy5lbnZpcm9ubWVudCB8fCAhWydkZXYnLCAnc3RhZ2luZycsICdwcm9kJ10uaW5jbHVkZXMoY29uZmlnLmVudmlyb25tZW50KSkge1xuICAgIHRocm93IG5ldyBFcnJvcignVmFsaWQgZW52aXJvbm1lbnQgKGRldiwgc3RhZ2luZywgcHJvZCkgaXMgcmVxdWlyZWQnKTtcbiAgfVxuICBcbiAgLy8gU2tpcCB2YWxpZGF0aW9uIGZvciBDREsgdG9rZW5zICh0aGV5IHdpbGwgYmUgcmVzb2x2ZWQgYXQgZGVwbG95bWVudCB0aW1lKVxuICBpZiAodHlwZW9mIGNvbmZpZy5tb25nb2RiVXJpID09PSAnc3RyaW5nJyAmJiAhY29uZmlnLm1vbmdvZGJVcmkuaW5jbHVkZXMoJyR7VG9rZW5bJykpIHtcbiAgICBpZiAoIWNvbmZpZy5tb25nb2RiVXJpLnN0YXJ0c1dpdGgoJ21vbmdvZGI6Ly8nKSAmJiAhY29uZmlnLm1vbmdvZGJVcmkuc3RhcnRzV2l0aCgnbW9uZ29kYitzcnY6Ly8nKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdNb25nb0RCIFVSSSBtdXN0IHN0YXJ0IHdpdGggbW9uZ29kYjovLyBvciBtb25nb2RiK3NydjovLycpO1xuICAgIH1cbiAgfVxuICBcbiAgaWYgKHR5cGVvZiBjb25maWcuand0U2VjcmV0ID09PSAnc3RyaW5nJyAmJiAhY29uZmlnLmp3dFNlY3JldC5pbmNsdWRlcygnJHtUb2tlblsnKSkge1xuICAgIGlmIChjb25maWcuand0U2VjcmV0Lmxlbmd0aCA8IDMyKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0pXVCBTZWNyZXQgbXVzdCBiZSBhdCBsZWFzdCAzMiBjaGFyYWN0ZXJzIGxvbmcnKTtcbiAgICB9XG4gIH1cbn0iXX0=