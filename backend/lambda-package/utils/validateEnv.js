#!/usr/bin/env ts-node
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
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateEnvironment = validateEnvironment;
const dotenv = __importStar(require("dotenv"));
const fs_1 = require("fs");
const path_1 = require("path");
if (process.env.NODE_ENV !== 'build' && !process.env.TS_NODE_COMPILER_OPTIONS) {
    try {
        dotenv.config();
    }
    catch (error) {
    }
}
const REQUIRED_ENV_VARS = [
    {
        name: 'NODE_ENV',
        required: true,
        description: 'Application environment',
        defaultValue: 'development',
        validator: value => ['development', 'staging', 'production', 'test'].includes(value),
    },
    {
        name: 'PORT',
        required: false,
        description: 'Server port',
        defaultValue: '5000',
        validator: value => !isNaN(parseInt(value)) && parseInt(value) > 0,
    },
    {
        name: 'DYNAMODB_TABLE_PREFIX',
        required: true,
        description: 'DynamoDB table prefix for organizing tables',
        validator: value => /^[a-zA-Z][a-zA-Z0-9-_]*$/.test(value) && value.length >= 3,
    },
    {
        name: 'JWT_SECRET',
        required: true,
        description: 'JWT signing secret',
        validator: value => value.length >= 32,
    },
    {
        name: 'JWT_EXPIRES_IN',
        required: false,
        description: 'JWT expiration time',
        defaultValue: '24h',
    },
    {
        name: 'CORS_ORIGIN',
        required: false,
        description: 'CORS allowed origins',
        defaultValue: 'http://localhost:3000',
    },
    {
        name: 'AWS_REGION',
        required: false,
        description: 'AWS region for services (automatically available in Lambda)',
        defaultValue: 'ap-south-1',
    },
    {
        name: 'S3_BUCKET_NAME',
        required: true,
        description: 'S3 bucket for file storage',
    },
    {
        name: 'AWS_ACCESS_KEY_ID',
        required: false,
        description: 'AWS access key (optional if using IAM roles)',
    },
    {
        name: 'AWS_SECRET_ACCESS_KEY',
        required: false,
        description: 'AWS secret key (optional if using IAM roles)',
    },
];
function validateEnvironment() {
    const errors = [];
    const warnings = [];
    let isValid = true;
    console.log('🔍 Validating Backend Environment Variables...\n');
    const envPath = (0, path_1.join)(process.cwd(), '.env');
    if (!(0, fs_1.existsSync)(envPath)) {
        warnings.push('No .env file found. Using system environment variables.');
    }
    for (const envVar of REQUIRED_ENV_VARS) {
        const value = process.env[envVar.name];
        if (!value) {
            if (envVar.required) {
                errors.push(`❌ ${envVar.name} is required but not set. ${envVar.description}`);
                isValid = false;
            }
            else if (envVar.defaultValue) {
                warnings.push(`⚠️  ${envVar.name} not set, using default: ${envVar.defaultValue}`);
                process.env[envVar.name] = envVar.defaultValue;
            }
            else {
                warnings.push(`⚠️  ${envVar.name} is optional but not set. ${envVar.description}`);
            }
        }
        else {
            if (envVar.validator && !envVar.validator(value)) {
                errors.push(`❌ ${envVar.name} has invalid value: ${value}`);
                isValid = false;
            }
            else {
                console.log(`✅ ${envVar.name}: Set and valid`);
            }
        }
    }
    if (process.env.NODE_ENV === 'production') {
        if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 64) {
            errors.push('❌ JWT_SECRET should be at least 64 characters in production');
            isValid = false;
        }
        if (process.env.CORS_ORIGIN === '*') {
            errors.push('❌ CORS_ORIGIN should not be wildcard (*) in production');
            isValid = false;
        }
    }
    const summary = `Environment validation ${isValid ? 'PASSED' : 'FAILED'}. ${errors.length} errors, ${warnings.length} warnings.`;
    return {
        isValid,
        errors,
        warnings,
        summary,
    };
}
function main() {
    const result = validateEnvironment();
    console.log('\n📋 Validation Summary:');
    console.log('======================');
    if (result.warnings.length > 0) {
        console.log('\n⚠️  Warnings:');
        result.warnings.forEach(warning => console.log(`  ${warning}`));
    }
    if (result.errors.length > 0) {
        console.log('\n❌ Errors:');
        result.errors.forEach(error => console.log(`  ${error}`));
    }
    console.log(`\n${result.summary}`);
    if (!result.isValid) {
        console.log('\n💡 To fix these issues:');
        console.log('1. Create a .env file in the backend directory');
        console.log('2. Copy .env.example to .env and fill in the required values');
        console.log('3. Ensure all required environment variables are set');
        process.exit(1);
    }
    else {
        console.log('\n✅ Environment validation passed!');
        process.exit(0);
    }
}
if (require.main === module) {
    main();
}
//# sourceMappingURL=validateEnv.js.map