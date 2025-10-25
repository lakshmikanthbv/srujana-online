"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBackendEnvironmentInfo = exports.runBackendValidation = exports.validateAWSConnectivity = exports.validateDatabaseConnectivity = exports.validateBackendEnvironment = void 0;
const validateBackendEnvironment = () => {
    const errors = [];
    const warnings = [];
    const requiredEnvVars = ['NODE_ENV', 'MONGODB_URI', 'JWT_SECRET'];
    const recommendedEnvVars = [
        'PORT',
        'CORS_ORIGIN',
        'JWT_EXPIRES_IN',
        'RATE_LIMIT_WINDOW_MS',
        'RATE_LIMIT_MAX_REQUESTS',
    ];
    const awsEnvVars = [
        'S3_BUCKET_NAME',
    ];
    requiredEnvVars.forEach(varName => {
        const value = process.env[varName];
        if (!value) {
            errors.push(`Missing required environment variable: ${varName}`);
        }
        else {
            switch (varName) {
                case 'NODE_ENV':
                    if (!['development', 'production', 'test'].includes(value)) {
                        errors.push(`Invalid NODE_ENV value: ${value}`);
                    }
                    break;
                case 'MONGODB_URI':
                    if (!isValidMongoUri(value)) {
                        errors.push(`Invalid MongoDB URI format: ${value}`);
                    }
                    break;
                case 'JWT_SECRET':
                    if (value.length < 32) {
                        warnings.push('JWT secret should be at least 32 characters long');
                    }
                    if (value === 'your-secret-key' || value.includes('change-this')) {
                        errors.push('JWT secret appears to be a placeholder - change it for production');
                    }
                    break;
            }
        }
    });
    recommendedEnvVars.forEach(varName => {
        const value = process.env[varName];
        if (!value) {
            warnings.push(`Recommended environment variable not set: ${varName}`);
        }
    });
    if (process.env.NODE_ENV === 'production') {
        awsEnvVars.forEach(varName => {
            const value = process.env[varName];
            if (!value) {
                errors.push(`Missing AWS environment variable for production: ${varName}`);
            }
        });
        const corsOrigin = process.env.CORS_ORIGIN;
        if (!corsOrigin || corsOrigin.includes('localhost')) {
            errors.push('CORS_ORIGIN should be set to production domain, not localhost');
        }
        const mongoUri = process.env.MONGODB_URI;
        if (mongoUri && mongoUri.includes('localhost')) {
            errors.push('Production should use MongoDB Atlas, not localhost');
        }
        const jwtSecret = process.env.JWT_SECRET;
        if (jwtSecret &&
            (jwtSecret.length < 64 ||
                !/[A-Z]/.test(jwtSecret) ||
                !/[a-z]/.test(jwtSecret) ||
                !/[0-9]/.test(jwtSecret))) {
            warnings.push('JWT secret should be longer and more complex for production');
        }
    }
    return {
        isValid: errors.length === 0,
        errors,
        warnings,
    };
};
exports.validateBackendEnvironment = validateBackendEnvironment;
const validateDatabaseConnectivity = async () => {
    const errors = [];
    const warnings = [];
    try {
        const mongoose = require('mongoose');
        const mongoUri = process.env.MONGODB_URI;
        if (!mongoUri) {
            errors.push('MongoDB URI not configured');
            return { isValid: false, errors, warnings };
        }
        const connection = await mongoose.createConnection(mongoUri, {
            serverSelectionTimeoutMS: 5000,
            maxPoolSize: 1,
        });
        await connection.db.admin().ping();
        await connection.close();
        console.log('✅ Database connectivity test passed');
    }
    catch (error) {
        errors.push(`Database connectivity test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    return {
        isValid: errors.length === 0,
        errors,
        warnings,
    };
};
exports.validateDatabaseConnectivity = validateDatabaseConnectivity;
const validateAWSConnectivity = async () => {
    const errors = [];
    const warnings = [];
    try {
        const hasAwsConfig = process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY;
        if (!hasAwsConfig) {
            if (process.env.NODE_ENV === 'production') {
                errors.push('AWS credentials not configured for production');
            }
            else {
                warnings.push('AWS credentials not configured (OK for development)');
            }
            return { isValid: errors.length === 0, errors, warnings };
        }
        const { S3Client, HeadBucketCommand } = require('@aws-sdk/client-s3');
        const clientConfig = {
            region: process.env.AWS_REGION || 'ap-south-1',
        };
        if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
            clientConfig.credentials = {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
            };
        }
        const s3Client = new S3Client(clientConfig);
        const bucketName = process.env.S3_BUCKET_NAME;
        if (bucketName) {
            try {
                const command = new HeadBucketCommand({ Bucket: bucketName });
                await s3Client.send(command);
                console.log('✅ S3 bucket connectivity test passed');
            }
            catch (error) {
                errors.push(`S3 bucket access failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
        }
        else {
            warnings.push('S3 bucket name not configured');
        }
    }
    catch (error) {
        errors.push(`AWS connectivity test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    return {
        isValid: errors.length === 0,
        errors,
        warnings,
    };
};
exports.validateAWSConnectivity = validateAWSConnectivity;
const runBackendValidation = async () => {
    console.log('🔍 Running backend environment validation...');
    const environment = (0, exports.validateBackendEnvironment)();
    const database = await (0, exports.validateDatabaseConnectivity)();
    const aws = await (0, exports.validateAWSConnectivity)();
    const allErrors = [...environment.errors, ...database.errors, ...aws.errors];
    const allWarnings = [
        ...environment.warnings,
        ...database.warnings,
        ...aws.warnings,
    ];
    const overall = {
        isValid: allErrors.length === 0,
        errors: allErrors,
        warnings: allWarnings,
    };
    if (overall.isValid) {
        console.log('✅ Backend environment validation passed');
    }
    else {
        console.error('❌ Backend environment validation failed');
        overall.errors.forEach(error => console.error(`  - ${error}`));
    }
    if (overall.warnings.length > 0) {
        console.warn('⚠️ Backend environment validation warnings:');
        overall.warnings.forEach(warning => console.warn(`  - ${warning}`));
    }
    return {
        overall,
        environment,
        database,
        aws,
    };
};
exports.runBackendValidation = runBackendValidation;
const isValidMongoUri = (uri) => {
    return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
};
const getBackendEnvironmentInfo = () => {
    return {
        nodeEnv: process.env.NODE_ENV,
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        port: process.env.PORT,
        mongoUri: process.env.MONGODB_URI ? '[CONFIGURED]' : '[NOT SET]',
        jwtSecret: process.env.JWT_SECRET ? '[CONFIGURED]' : '[NOT SET]',
        corsOrigin: process.env.CORS_ORIGIN,
        awsRegion: process.env.AWS_REGION,
        s3Bucket: process.env.S3_BUCKET_NAME,
        hasAwsCredentials: !!(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY),
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage(),
        cpuUsage: process.cpuUsage(),
    };
};
exports.getBackendEnvironmentInfo = getBackendEnvironmentInfo;
//# sourceMappingURL=environmentValidator.js.map