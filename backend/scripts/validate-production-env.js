#!/usr/bin/env node

/**
 * Production Environment Validation Script
 * 
 * This script validates that all required environment variables are properly
 * configured for production deployment of the Srujana Online Platform.
 * 
 * Usage:
 *   node scripts/validate-production-env.js
 *   node scripts/validate-production-env.js --env-file .env.production
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class ProductionEnvironmentValidator {
  constructor(envFilePath = '.env.production') {
    this.envFilePath = path.resolve(envFilePath);
    this.env = {};
    this.errors = [];
    this.warnings = [];
    this.validationResults = {};
  }

  /**
   * Load environment variables from file
   */
  loadEnvironmentFile() {
    try {
      if (!fs.existsSync(this.envFilePath)) {
        throw new Error(`Environment file not found: ${this.envFilePath}`);
      }

      const envContent = fs.readFileSync(this.envFilePath, 'utf8');
      const lines = envContent.split('\n');

      lines.forEach((line, index) => {
        line = line.trim();
        
        // Skip comments and empty lines
        if (line.startsWith('#') || line === '') {
          return;
        }

        // Parse key=value pairs
        const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
        if (match) {
          const [, key, value] = match;
          // Remove quotes if present
          this.env[key] = value.replace(/^["']|["']$/g, '');
        }
      });

      console.log(`✅ Loaded environment file: ${this.envFilePath}`);
      console.log(`📊 Found ${Object.keys(this.env).length} environment variables`);
      
    } catch (error) {
      this.errors.push(`Failed to load environment file: ${error.message}`);
    }
  }

  /**
   * Validate required environment variables
   */
  validateRequiredVariables() {
    const requiredVars = [
      'NODE_ENV',
      'DYNAMODB_TABLE_PREFIX',
      'JWT_SECRET',
      'CORS_ORIGIN',
      'AWS_REGION'
    ];

    console.log('\n🔍 Validating required environment variables...');

    requiredVars.forEach(varName => {
      if (!this.env[varName] || this.env[varName].includes('${')) {
        this.errors.push(`Missing or incomplete required variable: ${varName}`);
      } else {
        console.log(`✅ ${varName}: Present`);
      }
    });
  }

  /**
   * Validate NODE_ENV configuration
   */
  validateNodeEnv() {
    console.log('\n🔍 Validating NODE_ENV configuration...');
    
    const nodeEnv = this.env.NODE_ENV;
    
    if (nodeEnv !== 'production') {
      this.errors.push(`NODE_ENV must be 'production', got: ${nodeEnv}`);
    } else {
      console.log('✅ NODE_ENV: production');
    }
  }

  /**
   * Validate DynamoDB Configuration
   */
  validateDynamoDBConfig() {
    console.log('\n🔍 Validating DynamoDB Configuration...');
    
    const tablePrefix = this.env.DYNAMODB_TABLE_PREFIX;
    
    if (!mongoUri) {
      this.errors.push('MONGODB_URI is required');
      return;
    }

    // Check URI format
    if (!mongoUri.startsWith('mongodb+srv://') && !mongoUri.startsWith('mongodb://')) {
      this.errors.push('MONGODB_URI must start with mongodb:// or mongodb+srv://');
      return;
    }

    // Check for production-specific parameters
    const requiredParams = [
      'retryWrites=true',
      'w=majority',
      'maxPoolSize=3'
    ];

    const missingParams = requiredParams.filter(param => !mongoUri.includes(param));
    if (missingParams.length > 0) {
      this.warnings.push(`MongoDB URI missing recommended parameters: ${missingParams.join(', ')}`);
    }

    // Check for SSL
    if (mongoUri.startsWith('mongodb+srv://')) {
      console.log('✅ MongoDB URI: Using SSL (mongodb+srv)');
    } else if (mongoUri.includes('ssl=true')) {
      console.log('✅ MongoDB URI: SSL enabled');
    } else {
      this.warnings.push('MongoDB URI should use SSL for production');
    }

    // Check database name
    const dbMatch = mongoUri.match(/\/([^?]+)/);
    if (dbMatch && dbMatch[1] === 'srujana-online') {
      console.log('✅ MongoDB URI: Production database name');
    } else {
      this.warnings.push('MongoDB URI should use production database name (srujana-online)');
    }

    console.log('✅ MongoDB URI: Format valid');
  }

  /**
   * Validate JWT Secret
   */
  validateJWTSecret() {
    console.log('\n🔍 Validating JWT Secret...');
    
    const jwtSecret = this.env.JWT_SECRET;
    
    if (!jwtSecret) {
      this.errors.push('JWT_SECRET is required');
      return;
    }

    // Check length
    if (jwtSecret.length < 64) {
      this.errors.push(`JWT_SECRET must be at least 64 characters, got: ${jwtSecret.length}`);
    } else {
      console.log(`✅ JWT Secret: Length (${jwtSecret.length} characters)`);
    }

    // Check character diversity
    const hasUppercase = /[A-Z]/.test(jwtSecret);
    const hasLowercase = /[a-z]/.test(jwtSecret);
    const hasNumbers = /[0-9]/.test(jwtSecret);
    const hasSpecialChars = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(jwtSecret);

    const diversityIssues = [];
    if (!hasUppercase) diversityIssues.push('uppercase letters');
    if (!hasLowercase) diversityIssues.push('lowercase letters');
    if (!hasNumbers) diversityIssues.push('numbers');
    if (!hasSpecialChars) diversityIssues.push('special characters');

    if (diversityIssues.length > 0) {
      this.warnings.push(`JWT Secret missing: ${diversityIssues.join(', ')}`);
    } else {
      console.log('✅ JWT Secret: Character diversity');
    }

    // Check for common weak patterns
    if (jwtSecret.includes('password') || jwtSecret.includes('secret') || jwtSecret.includes('123456')) {
      this.warnings.push('JWT Secret contains common weak patterns');
    }
  }

  /**
   * Validate CORS configuration
   */
  validateCORSOrigin() {
    console.log('\n🔍 Validating CORS configuration...');
    
    const corsOrigin = this.env.CORS_ORIGIN;
    
    if (!corsOrigin) {
      this.errors.push('CORS_ORIGIN is required');
      return;
    }

    // Check for wildcard in production
    if (corsOrigin === '*') {
      this.errors.push('CORS_ORIGIN should not be wildcard (*) in production');
      return;
    }

    // Parse multiple origins
    const origins = corsOrigin.split(',').map(origin => origin.trim());
    
    origins.forEach(origin => {
      if (!origin.startsWith('https://')) {
        this.warnings.push(`CORS origin should use HTTPS: ${origin}`);
      }
      
      // Check for CloudFront distribution format
      if (origin.includes('cloudfront.net')) {
        console.log(`   - CloudFront: ${origin}`);
      } else {
        console.log(`   - Custom domain: ${origin}`);
      }
    });

    console.log(`✅ CORS Origin: ${origins.length} origin(s) configured`);
    
    if (origins.length === 1 && origins[0].includes('cloudfront.net')) {
      console.log('ℹ️  Note: Only CloudFront origin configured. Custom domains can be added later.');
    }
  }

  /**
   * Validate AWS configuration
   */
  validateAWSConfiguration() {
    console.log('\n🔍 Validating AWS configuration...');
    
    const awsRegion = this.env.AWS_REGION;
    
    if (awsRegion !== 'ap-south-1') {
      this.warnings.push(`AWS_REGION should be 'ap-south-1' for Mumbai region, got: ${awsRegion}`);
    } else {
      console.log('✅ AWS Region: ap-south-1 (Mumbai)');
    }

    // Check S3 bucket name
    const s3Bucket = this.env.S3_BUCKET_NAME;
    if (s3Bucket && !s3Bucket.includes('prod')) {
      this.warnings.push('S3 bucket name should include "prod" for production');
    }
  }

  /**
   * Validate security configuration
   */
  validateSecurityConfiguration() {
    console.log('\n🔍 Validating security configuration...');
    
    // Check Helmet
    if (this.env.HELMET_ENABLED !== 'true') {
      this.warnings.push('HELMET_ENABLED should be true for production security');
    } else {
      console.log('✅ Security: Helmet enabled');
    }

    // Check Trust Proxy
    if (this.env.TRUST_PROXY !== 'true') {
      this.warnings.push('TRUST_PROXY should be true for Lambda deployment');
    } else {
      console.log('✅ Security: Trust proxy enabled');
    }

    // Check log level
    if (this.env.LOG_LEVEL !== 'error' && this.env.LOG_LEVEL !== 'warn') {
      this.warnings.push('LOG_LEVEL should be "error" or "warn" for production');
    } else {
      console.log(`✅ Security: Log level (${this.env.LOG_LEVEL})`);
    }
  }

  /**
   * Validate rate limiting configuration
   */
  validateRateLimiting() {
    console.log('\n🔍 Validating rate limiting configuration...');
    
    const rateLimitMax = parseInt(this.env.RATE_LIMIT_MAX_REQUESTS);
    const authRateLimitMax = parseInt(this.env.AUTH_RATE_LIMIT_MAX_REQUESTS);
    
    if (rateLimitMax > 200) {
      this.warnings.push(`RATE_LIMIT_MAX_REQUESTS is high for production: ${rateLimitMax}`);
    } else {
      console.log(`✅ Rate Limiting: General (${rateLimitMax} requests)`);
    }
    
    if (authRateLimitMax > 5) {
      this.warnings.push(`AUTH_RATE_LIMIT_MAX_REQUESTS is high for production: ${authRateLimitMax}`);
    } else {
      console.log(`✅ Rate Limiting: Auth (${authRateLimitMax} requests)`);
    }
  }

  /**
   * Run all validations
   */
  async validate() {
    console.log('🔐 Production Environment Validation');
    console.log('=====================================');
    
    this.loadEnvironmentFile();
    
    if (this.errors.length > 0) {
      this.displayResults();
      return false;
    }

    this.validateRequiredVariables();
    this.validateNodeEnv();
    this.validateMongoDBURI();
    this.validateJWTSecret();
    this.validateCORSOrigin();
    this.validateAWSConfiguration();
    this.validateSecurityConfiguration();
    this.validateRateLimiting();

    this.displayResults();
    
    return this.errors.length === 0;
  }

  /**
   * Display validation results
   */
  displayResults() {
    console.log('\n📊 Validation Results');
    console.log('=====================');
    
    if (this.errors.length === 0 && this.warnings.length === 0) {
      console.log('🎉 All validations passed! Environment is ready for production.');
      return;
    }

    if (this.errors.length > 0) {
      console.log('\n❌ Errors (must be fixed):');
      this.errors.forEach((error, index) => {
        console.log(`   ${index + 1}. ${error}`);
      });
    }

    if (this.warnings.length > 0) {
      console.log('\n⚠️  Warnings (recommended fixes):');
      this.warnings.forEach((warning, index) => {
        console.log(`   ${index + 1}. ${warning}`);
      });
    }

    console.log('\n📋 Summary:');
    console.log(`   - Errors: ${this.errors.length}`);
    console.log(`   - Warnings: ${this.warnings.length}`);
    console.log(`   - Status: ${this.errors.length === 0 ? '✅ Ready' : '❌ Not Ready'}`);
  }

  /**
   * Generate AWS Parameter Store commands for secrets
   */
  generateParameterStoreCommands() {
    if (!this.env.JWT_SECRET || !this.env.MONGODB_URI) {
      console.log('⚠️  Cannot generate Parameter Store commands - missing secrets');
      return;
    }

    console.log('\n📋 AWS Parameter Store Commands:');
    console.log('=================================');
    console.log('# Store JWT Secret');
    console.log(`aws ssm put-parameter \\`);
    console.log(`  --name "/srujana-online/prod/jwt-secret" \\`);
    console.log(`  --value "${this.env.JWT_SECRET}" \\`);
    console.log(`  --type "SecureString" \\`);
    console.log(`  --description "JWT Secret for Srujana Online Production" \\`);
    console.log(`  --overwrite`);
    console.log('');
    console.log('# Store MongoDB URI');
    console.log(`aws ssm put-parameter \\`);
    console.log(`  --name "/srujana-online/prod/mongodb-uri" \\`);
    console.log(`  --value "${this.env.MONGODB_URI}" \\`);
    console.log(`  --type "SecureString" \\`);
    console.log(`  --description "MongoDB URI for Srujana Online Production" \\`);
    console.log(`  --overwrite`);
  }
}

// CLI Interface
async function main() {
  const args = process.argv.slice(2);
  const envFile = args.find(arg => arg.startsWith('--env-file='))?.split('=')[1] || '.env.production';
  
  const validator = new ProductionEnvironmentValidator(envFile);
  
  try {
    const isValid = await validator.validate();
    
    if (args.includes('--generate-aws-commands')) {
      validator.generateParameterStoreCommands();
    }
    
    process.exit(isValid ? 0 : 1);
    
  } catch (error) {
    console.error('❌ Validation failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = ProductionEnvironmentValidator;