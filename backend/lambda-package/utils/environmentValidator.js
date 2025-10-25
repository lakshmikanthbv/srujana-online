"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getValidationSummary = exports.validateS3Config = exports.validateDynamoDBConfig = exports.validateEnvironment = void 0;
const config_1 = __importDefault(require("../config"));
const validateEnvironment = () => {
    const errors = [];
    const warnings = [];
    const requiredVars = [
        'JWT_SECRET',
        'AWS_REGION',
        'DYNAMODB_TABLE_PREFIX'
    ];
    for (const varName of requiredVars) {
        if (!process.env[varName]) {
            errors.push(`${varName} is required but not set`);
        }
    }
    const jwtSecret = process.env.JWT_SECRET;
    if (jwtSecret && jwtSecret.length < 32) {
        warnings.push('JWT_SECRET should be at least 32 characters long for security');
    }
    if (!process.env.AWS_ACCESS_KEY_ID && !process.env.AWS_PROFILE) {
        warnings.push('Neither AWS_ACCESS_KEY_ID nor AWS_PROFILE is set');
    }
    if (process.env.AWS_ACCESS_KEY_ID && !process.env.AWS_SECRET_ACCESS_KEY) {
        errors.push('AWS_SECRET_ACCESS_KEY is required when AWS_ACCESS_KEY_ID is set');
    }
    if (!process.env.S3_BUCKET_NAME) {
        warnings.push('S3_BUCKET_NAME is not set - file uploads will not work');
    }
    if (config_1.default.NODE_ENV === 'production' && !process.env.AWS_REGION) {
        errors.push('AWS_REGION should be set for production DynamoDB');
    }
    if (jwtSecret && jwtSecret.length < 32) {
        warnings.push('JWT_SECRET should be at least 32 characters for production security');
    }
    return {
        isValid: errors.length === 0,
        errors,
        warnings
    };
};
exports.validateEnvironment = validateEnvironment;
const validateDynamoDBConfig = () => {
    const errors = [];
    const warnings = [];
    const tablePrefix = process.env.DYNAMODB_TABLE_PREFIX;
    if (!tablePrefix) {
        errors.push('DYNAMODB_TABLE_PREFIX is required');
    }
    else if (!/^[a-zA-Z0-9_-]+$/.test(tablePrefix)) {
        errors.push('DYNAMODB_TABLE_PREFIX must contain only alphanumeric characters, hyphens, and underscores');
    }
    const region = process.env.AWS_REGION;
    if (!region) {
        errors.push('AWS_REGION is required for DynamoDB');
    }
    return {
        isValid: errors.length === 0,
        errors,
        warnings
    };
};
exports.validateDynamoDBConfig = validateDynamoDBConfig;
const validateS3Config = () => {
    const errors = [];
    const warnings = [];
    const bucketName = process.env.S3_BUCKET_NAME;
    if (!bucketName) {
        warnings.push('S3_BUCKET_NAME is not set - file uploads will be disabled');
    }
    else if (!/^[a-z0-9.-]+$/.test(bucketName)) {
        errors.push('S3_BUCKET_NAME must be a valid S3 bucket name (lowercase, numbers, dots, hyphens only)');
    }
    return {
        isValid: errors.length === 0,
        errors,
        warnings
    };
};
exports.validateS3Config = validateS3Config;
const getValidationSummary = () => {
    const environment = (0, exports.validateEnvironment)();
    const dynamodb = (0, exports.validateDynamoDBConfig)();
    const s3 = (0, exports.validateS3Config)();
    const overall = {
        isValid: environment.isValid && dynamodb.isValid && s3.isValid,
        errors: [...environment.errors, ...dynamodb.errors, ...s3.errors],
        warnings: [...environment.warnings, ...dynamodb.warnings, ...s3.warnings]
    };
    return {
        overall,
        environment,
        dynamodb,
        s3
    };
};
exports.getValidationSummary = getValidationSummary;
//# sourceMappingURL=environmentValidator.js.map