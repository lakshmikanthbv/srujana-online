#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import 'dotenv/config';
import { BackendStack } from '../lib/backend-stack';
import { FrontendStack } from '../lib/frontend-stack';

// Simplified configuration - use environment variables directly
// For production deployment, set environment variables directly instead of using .env files

const app = new cdk.App();

// Configuration for ap-south-1 (Mumbai) region
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT || '240191057233',
  region: 'ap-south-1'
};

// Stack configuration
const stackConfig = {
  environment: 'prod' as const,
  region: 'ap-south-1' as const,
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  domainName: process.env.DOMAIN_NAME,
  certificateArn: process.env.CERTIFICATE_ARN,
  // Enable DynamoDB for production deployment
  enableDynamoDB: true,
  freeTierOptimized: true
};

// Create backend stack
const backendStack = new BackendStack(app, 'SrujanaOnlineBackendStackV2', {
  env,
  config: stackConfig,
  description: 'SrujanaOnline Backend Infrastructure - Lambda, API Gateway, S3'
});

// Create frontend stack
const frontendStack = new FrontendStack(app, 'SrujanaOnlineFrontendStackV2', {
  env,
  config: stackConfig,
  apiUrl: backendStack.apiUrl,
  description: 'SrujanaOnline Frontend Infrastructure - S3, CloudFront'
});

// Add dependency to ensure backend is deployed first
frontendStack.addDependency(backendStack);

// Add tags to all resources
cdk.Tags.of(app).add('Project', 'SrujanaOnline');
cdk.Tags.of(app).add('Environment', stackConfig.environment);
cdk.Tags.of(app).add('ManagedBy', 'CDK');