#!/usr/bin/env node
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
const cdk = __importStar(require("aws-cdk-lib"));
require("dotenv/config");
const backend_stack_1 = require("../lib/backend-stack");
const frontend_stack_1 = require("../lib/frontend-stack");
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
    environment: 'prod',
    region: 'ap-south-1',
    mongodbUri: process.env.MONGODB_URI || '',
    jwtSecret: process.env.JWT_SECRET || '',
    domainName: process.env.DOMAIN_NAME,
    certificateArn: process.env.CERTIFICATE_ARN,
    // Enable DynamoDB for production deployment
    enableDynamoDB: true,
    freeTierOptimized: true
};
// Create backend stack
const backendStack = new backend_stack_1.BackendStack(app, 'SrujanaOnlineBackendStackV2', {
    env,
    config: stackConfig,
    description: 'SrujanaOnline Backend Infrastructure - Lambda, API Gateway, S3'
});
// Create frontend stack
const frontendStack = new frontend_stack_1.FrontendStack(app, 'SrujanaOnlineFrontendStackV2', {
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
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic3J1amFuYS1vbmxpbmUuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJzcnVqYW5hLW9ubGluZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUNBLGlEQUFtQztBQUNuQyx5QkFBdUI7QUFDdkIsd0RBQW9EO0FBQ3BELDBEQUFzRDtBQUV0RCxnRUFBZ0U7QUFDaEUsNEZBQTRGO0FBRTVGLE1BQU0sR0FBRyxHQUFHLElBQUksR0FBRyxDQUFDLEdBQUcsRUFBRSxDQUFDO0FBRTFCLCtDQUErQztBQUMvQyxNQUFNLEdBQUcsR0FBRztJQUNWLE9BQU8sRUFBRSxPQUFPLENBQUMsR0FBRyxDQUFDLG1CQUFtQixJQUFJLGNBQWM7SUFDMUQsTUFBTSxFQUFFLFlBQVk7Q0FDckIsQ0FBQztBQUVGLHNCQUFzQjtBQUN0QixNQUFNLFdBQVcsR0FBRztJQUNsQixXQUFXLEVBQUUsTUFBZTtJQUM1QixNQUFNLEVBQUUsWUFBcUI7SUFDN0IsVUFBVSxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsV0FBVyxJQUFJLEVBQUU7SUFDekMsU0FBUyxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsVUFBVSxJQUFJLEVBQUU7SUFDdkMsVUFBVSxFQUFFLE9BQU8sQ0FBQyxHQUFHLENBQUMsV0FBVztJQUNuQyxjQUFjLEVBQUUsT0FBTyxDQUFDLEdBQUcsQ0FBQyxlQUFlO0lBQzNDLDRDQUE0QztJQUM1QyxjQUFjLEVBQUUsSUFBSTtJQUNwQixpQkFBaUIsRUFBRSxJQUFJO0NBQ3hCLENBQUM7QUFFRix1QkFBdUI7QUFDdkIsTUFBTSxZQUFZLEdBQUcsSUFBSSw0QkFBWSxDQUFDLEdBQUcsRUFBRSw2QkFBNkIsRUFBRTtJQUN4RSxHQUFHO0lBQ0gsTUFBTSxFQUFFLFdBQVc7SUFDbkIsV0FBVyxFQUFFLGdFQUFnRTtDQUM5RSxDQUFDLENBQUM7QUFFSCx3QkFBd0I7QUFDeEIsTUFBTSxhQUFhLEdBQUcsSUFBSSw4QkFBYSxDQUFDLEdBQUcsRUFBRSw4QkFBOEIsRUFBRTtJQUMzRSxHQUFHO0lBQ0gsTUFBTSxFQUFFLFdBQVc7SUFDbkIsTUFBTSxFQUFFLFlBQVksQ0FBQyxNQUFNO0lBQzNCLFdBQVcsRUFBRSx3REFBd0Q7Q0FDdEUsQ0FBQyxDQUFDO0FBRUgscURBQXFEO0FBQ3JELGFBQWEsQ0FBQyxhQUFhLENBQUMsWUFBWSxDQUFDLENBQUM7QUFFMUMsNEJBQTRCO0FBQzVCLEdBQUcsQ0FBQyxJQUFJLENBQUMsRUFBRSxDQUFDLEdBQUcsQ0FBQyxDQUFDLEdBQUcsQ0FBQyxTQUFTLEVBQUUsZUFBZSxDQUFDLENBQUM7QUFDakQsR0FBRyxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsR0FBRyxDQUFDLENBQUMsR0FBRyxDQUFDLGFBQWEsRUFBRSxXQUFXLENBQUMsV0FBVyxDQUFDLENBQUM7QUFDN0QsR0FBRyxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUMsR0FBRyxDQUFDLENBQUMsR0FBRyxDQUFDLFdBQVcsRUFBRSxLQUFLLENBQUMsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbIiMhL3Vzci9iaW4vZW52IG5vZGVcbmltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XG5pbXBvcnQgJ2RvdGVudi9jb25maWcnO1xuaW1wb3J0IHsgQmFja2VuZFN0YWNrIH0gZnJvbSAnLi4vbGliL2JhY2tlbmQtc3RhY2snO1xuaW1wb3J0IHsgRnJvbnRlbmRTdGFjayB9IGZyb20gJy4uL2xpYi9mcm9udGVuZC1zdGFjayc7XG5cbi8vIFNpbXBsaWZpZWQgY29uZmlndXJhdGlvbiAtIHVzZSBlbnZpcm9ubWVudCB2YXJpYWJsZXMgZGlyZWN0bHlcbi8vIEZvciBwcm9kdWN0aW9uIGRlcGxveW1lbnQsIHNldCBlbnZpcm9ubWVudCB2YXJpYWJsZXMgZGlyZWN0bHkgaW5zdGVhZCBvZiB1c2luZyAuZW52IGZpbGVzXG5cbmNvbnN0IGFwcCA9IG5ldyBjZGsuQXBwKCk7XG5cbi8vIENvbmZpZ3VyYXRpb24gZm9yIGFwLXNvdXRoLTEgKE11bWJhaSkgcmVnaW9uXG5jb25zdCBlbnYgPSB7XG4gIGFjY291bnQ6IHByb2Nlc3MuZW52LkNES19ERUZBVUxUX0FDQ09VTlQgfHwgJzI0MDE5MTA1NzIzMycsXG4gIHJlZ2lvbjogJ2FwLXNvdXRoLTEnXG59O1xuXG4vLyBTdGFjayBjb25maWd1cmF0aW9uXG5jb25zdCBzdGFja0NvbmZpZyA9IHtcbiAgZW52aXJvbm1lbnQ6ICdwcm9kJyBhcyBjb25zdCxcbiAgcmVnaW9uOiAnYXAtc291dGgtMScgYXMgY29uc3QsXG4gIG1vbmdvZGJVcmk6IHByb2Nlc3MuZW52Lk1PTkdPREJfVVJJIHx8ICcnLFxuICBqd3RTZWNyZXQ6IHByb2Nlc3MuZW52LkpXVF9TRUNSRVQgfHwgJycsXG4gIGRvbWFpbk5hbWU6IHByb2Nlc3MuZW52LkRPTUFJTl9OQU1FLFxuICBjZXJ0aWZpY2F0ZUFybjogcHJvY2Vzcy5lbnYuQ0VSVElGSUNBVEVfQVJOLFxuICAvLyBFbmFibGUgRHluYW1vREIgZm9yIHByb2R1Y3Rpb24gZGVwbG95bWVudFxuICBlbmFibGVEeW5hbW9EQjogdHJ1ZSxcbiAgZnJlZVRpZXJPcHRpbWl6ZWQ6IHRydWVcbn07XG5cbi8vIENyZWF0ZSBiYWNrZW5kIHN0YWNrXG5jb25zdCBiYWNrZW5kU3RhY2sgPSBuZXcgQmFja2VuZFN0YWNrKGFwcCwgJ1NydWphbmFPbmxpbmVCYWNrZW5kU3RhY2tWMicsIHtcbiAgZW52LFxuICBjb25maWc6IHN0YWNrQ29uZmlnLFxuICBkZXNjcmlwdGlvbjogJ1NydWphbmFPbmxpbmUgQmFja2VuZCBJbmZyYXN0cnVjdHVyZSAtIExhbWJkYSwgQVBJIEdhdGV3YXksIFMzJ1xufSk7XG5cbi8vIENyZWF0ZSBmcm9udGVuZCBzdGFja1xuY29uc3QgZnJvbnRlbmRTdGFjayA9IG5ldyBGcm9udGVuZFN0YWNrKGFwcCwgJ1NydWphbmFPbmxpbmVGcm9udGVuZFN0YWNrVjInLCB7XG4gIGVudixcbiAgY29uZmlnOiBzdGFja0NvbmZpZyxcbiAgYXBpVXJsOiBiYWNrZW5kU3RhY2suYXBpVXJsLFxuICBkZXNjcmlwdGlvbjogJ1NydWphbmFPbmxpbmUgRnJvbnRlbmQgSW5mcmFzdHJ1Y3R1cmUgLSBTMywgQ2xvdWRGcm9udCdcbn0pO1xuXG4vLyBBZGQgZGVwZW5kZW5jeSB0byBlbnN1cmUgYmFja2VuZCBpcyBkZXBsb3llZCBmaXJzdFxuZnJvbnRlbmRTdGFjay5hZGREZXBlbmRlbmN5KGJhY2tlbmRTdGFjayk7XG5cbi8vIEFkZCB0YWdzIHRvIGFsbCByZXNvdXJjZXNcbmNkay5UYWdzLm9mKGFwcCkuYWRkKCdQcm9qZWN0JywgJ1NydWphbmFPbmxpbmUnKTtcbmNkay5UYWdzLm9mKGFwcCkuYWRkKCdFbnZpcm9ubWVudCcsIHN0YWNrQ29uZmlnLmVudmlyb25tZW50KTtcbmNkay5UYWdzLm9mKGFwcCkuYWRkKCdNYW5hZ2VkQnknLCAnQ0RLJyk7Il19