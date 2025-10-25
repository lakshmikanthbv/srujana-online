# Design Document: AWS Amplify Frontend Migration

## Overview

This design outlines the migration of the Srujana Online frontend from the current AWS S3 + CloudFront deployment to AWS Amplify Hosting. The migration will simplify infrastructure management, reduce costs, and improve the developer experience while maintaining all current functionality.

### Current Architecture

The existing frontend deployment uses:
- **S3 Bucket**: Static file hosting with versioning and lifecycle rules
- **CloudFront Distribution**: Global CDN with custom error responses for SPA routing
- **Origin Access Identity (OAI)**: Secure access between CloudFront and S3
- **Custom Domain**: Optional SSL certificate and Route53 integration
- **CDK Infrastructure**: Complex StaticWebsite construct with 500+ lines of code
- **Manual Deployment**: Build + upload to S3 + CloudFront invalidation

### Target Architecture

The new Amplify-based deployment will use:
- **AWS Amplify Hosting**: Fully managed static site hosting with built-in CDN
- **Git Integration**: Automatic deployments from repository branches
- **Built-in SSL**: Automatic HTTPS with managed certificates
- **Custom Domain**: Simplified domain configuration through Amplify console
- **Simplified CDK**: Minimal Amplify app configuration (~50 lines)
- **Automatic Deployment**: Git push triggers build and deployment

## Architecture

### High-Level Architecture Diagram

```mermaid
graph TB
    subgraph "Current Architecture"
        A1[Git Repository] --> B1[Manual Build]
        B1 --> C1[S3 Upload]
        C1 --> D1[CloudFront Invalidation]
        D1 --> E1[S3 Bucket]
        E1 --> F1[CloudFront Distribution]
        F1 --> G1[Users]
    end
    
    subgraph "Target Architecture"
        A2[Git Repository] --> B2[Amplify Hosting]
        B2 --> C2[Automatic Build]
        C2 --> D2[Automatic Deployment]
        D2 --> E2[Built-in CDN]
        E2 --> F2[Users]
    end
```

### Infrastructure Comparison

| Component | Current (S3 + CloudFront) | Target (Amplify) |
|-----------|---------------------------|------------------|
| Static Hosting | S3 Bucket | Amplify Hosting |
| CDN | CloudFront Distribution | Built-in CDN |
| SSL/TLS | ACM Certificate + CloudFront | Automatic SSL |
| Domain Management | Route53 + Manual Config | Amplify Domain Management |
| Deployment | Manual S3 Upload + Invalidation | Git-based Auto Deploy |
| Build Process | Local/CI Build + Upload | Amplify Build Service |
| Infrastructure Code | 500+ lines CDK | ~50 lines CDK |
| Cost | $2-8/month | $1-3/month |

## Components and Interfaces

### 1. Amplify Application Configuration

**Purpose**: Replace the complex StaticWebsite construct with a simple Amplify app

**CDK Implementation**:
```typescript
import * as amplify from 'aws-cdk-lib/aws-amplify';

const amplifyApp = new amplify.App(this, 'SrujanaOnlineApp', {
  sourceCodeProvider: new amplify.GitHubSourceCodeProvider({
    owner: 'your-github-username',
    repository: 'srujana-online',
    oauthToken: cdk.SecretValue.secretsManager('github-token')
  }),
  buildSpec: amplify.BuildSpec.fromObjectToYaml({
    version: '1.0',
    frontend: {
      phases: {
        preBuild: {
          commands: ['cd frontend', 'yarn install']
        },
        build: {
          commands: ['yarn build:prod']
        }
      },
      artifacts: {
        baseDirectory: 'frontend/dist',
        files: ['**/*']
      }
    }
  }),
  environmentVariables: {
    VITE_API_BASE_URL: apiUrl,
    VITE_APP_NAME: 'Srujana Online',
    VITE_ENVIRONMENT: 'production'
  }
});
```

**Key Features**:
- Git-based source code integration
- Automatic build configuration for Vite
- Environment variable injection
- Built-in CDN and SSL

### 2. Branch Configuration

**Purpose**: Configure production branch for automatic deployments

**Implementation**:
```typescript
const prodBranch = amplifyApp.addBranch('main', {
  branchName: 'main',
  stage: 'PRODUCTION',
  autoBuild: true,
  environmentVariables: {
    VITE_API_BASE_URL: apiUrl,
    VITE_ENVIRONMENT: 'production'
  }
});
```

**Features**:
- Automatic builds on main branch push
- Production environment variables
- Branch-specific configuration

### 3. Custom Domain Integration

**Purpose**: Maintain existing domain configuration with simplified setup

**Implementation**:
```typescript
if (props.domainName && props.certificateArn) {
  const domain = amplifyApp.addDomain(props.domainName, {
    subDomains: [
      {
        branch: prodBranch,
        prefix: amplify.SubDomainPrefix.WWW
      }
    ]
  });
}
```

**Benefits**:
- Automatic SSL certificate management
- Simplified DNS configuration
- No manual Route53 setup required

### 4. Build Configuration

**Purpose**: Optimize build process for Amplify environment

**Amplify Build Spec**:
```yaml
version: 1.0
frontend:
  phases:
    preBuild:
      commands:
        - cd frontend
        - yarn install
    build:
      commands:
        - yarn build:prod
  artifacts:
    baseDirectory: frontend/dist
    files:
      - '**/*'
  cache:
    paths:
      - frontend/node_modules/**/*
```

**Optimizations**:
- Dependency caching for faster builds
- Production build configuration
- Proper artifact directory specification

## Data Models

### Environment Configuration

The existing environment configuration will be simplified:

**Current Configuration** (`frontend/src/config/environment.ts`):
- Complex environment detection logic
- Multiple environment support (dev/staging/prod)
- Manual API URL configuration

**Target Configuration**:
- Single production environment
- Amplify environment variables
- Simplified configuration logic

**Updated Environment Config**:
```typescript
interface EnvironmentConfig {
  apiBaseUrl: string
  appName: string
  appVersion: string
  environment: 'production'
  enableDevTools: boolean
  enableAnalytics: boolean
}

const getEnvironmentConfig = (): EnvironmentConfig => ({
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'https://weaj7fpem6.execute-api.ap-south-1.amazonaws.com/prod/api',
  appName: import.meta.env.VITE_APP_NAME || 'Srujana Online',
  appVersion: import.meta.env.VITE_APP_VERSION || '1.0.0',
  environment: 'production',
  enableDevTools: false,
  enableAnalytics: true
})
```

### CDK Stack Configuration

**Current FrontendStack** (500+ lines):
- Complex StaticWebsite construct
- S3 bucket configuration
- CloudFront distribution setup
- OAI configuration
- Route53 integration
- Custom error responses
- Cache policies
- Monitoring setup

**Target FrontendStack** (~50 lines):
- Simple Amplify app configuration
- Git integration
- Environment variables
- Optional custom domain
- Basic outputs

## Error Handling

### Build Failures

**Amplify Build Error Handling**:
- Automatic build failure notifications
- Build logs accessible through AWS Console
- Webhook integration for build status
- Automatic retry on transient failures

**Error Recovery**:
- Previous successful deployment remains active during failed builds
- Manual rollback through Amplify console
- Build artifact retention for debugging

### Deployment Failures

**Rollback Strategy**:
- Amplify maintains previous successful deployment
- Instant rollback capability through console or CLI
- No downtime during failed deployments

**Monitoring**:
- CloudWatch integration for build metrics
- Custom alarms for build failures
- SNS notifications for deployment events

## Testing Strategy

### Pre-Migration Testing

1. **Infrastructure Validation**:
   - CDK synthesis validation
   - Amplify app configuration testing
   - Environment variable validation

2. **Build Process Testing**:
   - Local build verification
   - Amplify build spec validation
   - Dependency resolution testing

### Migration Testing

1. **Parallel Deployment**:
   - Deploy Amplify app alongside existing infrastructure
   - Compare functionality between deployments
   - Performance testing and comparison

2. **DNS Cutover Testing**:
   - Test custom domain configuration
   - SSL certificate validation
   - Route53 record updates

### Post-Migration Testing

1. **Functionality Testing**:
   - Complete application functionality verification
   - API integration testing
   - SPA routing validation

2. **Performance Testing**:
   - Load time comparison
   - CDN performance validation
   - Global accessibility testing

## Migration Strategy

### Phase 1: Infrastructure Cleanup

**Objective**: Remove existing S3 + CloudFront infrastructure

**Steps**:
1. Backup current deployment configuration
2. Document existing custom domain settings
3. Destroy existing CDK stacks
4. Verify complete resource cleanup
5. Validate no residual costs

**Validation**:
- CloudFormation stack deletion confirmation
- S3 bucket removal verification
- CloudFront distribution cleanup
- Route53 record cleanup (if applicable)

### Phase 2: Amplify Setup

**Objective**: Create new Amplify-based infrastructure

**Steps**:
1. Update CDK stack to use Amplify constructs
2. Configure Git integration
3. Set up build specifications
4. Configure environment variables
5. Deploy new infrastructure

**Validation**:
- Amplify app creation confirmation
- Git integration testing
- Build process validation
- Environment variable verification

### Phase 3: Domain Migration

**Objective**: Migrate custom domain to Amplify (if applicable)

**Steps**:
1. Configure custom domain in Amplify
2. Update DNS records
3. Validate SSL certificate
4. Test domain accessibility

**Validation**:
- Domain resolution testing
- SSL certificate validation
- HTTPS accessibility confirmation

### Phase 4: Codebase Cleanup

**Objective**: Remove obsolete code and configurations

**Steps**:
1. Remove StaticWebsite construct
2. Clean up deployment scripts
3. Update documentation
4. Remove unused dependencies
5. Update build configurations

**Validation**:
- Code compilation verification
- Dependency audit
- Documentation accuracy review

## Cost Analysis

### Current Costs (S3 + CloudFront)

**Monthly Estimates**:
- S3 Storage (1GB): $0.023
- S3 Requests (10K): $0.004
- CloudFront (5GB transfer): $0.425
- Route53 (hosted zone): $0.50
- **Total**: ~$0.95-2.00/month

**Additional Costs**:
- CloudFront invalidations: $0.005 per 1000 paths
- Data transfer overages: $0.085/GB
- Certificate management overhead

### Target Costs (Amplify)

**Monthly Estimates**:
- Amplify Hosting (5GB served): $0.75
- Build minutes (10 builds): $0.10
- **Total**: ~$0.85/month

**Benefits**:
- No separate CloudFront costs
- No S3 storage costs
- No invalidation costs
- Simplified billing

**Cost Savings**: 15-60% reduction depending on usage patterns

## Security Considerations

### Current Security Model

- S3 bucket with blocked public access
- CloudFront OAI for secure access
- Custom security headers via response headers policy
- Manual SSL certificate management

### Amplify Security Model

- Built-in security best practices
- Automatic SSL certificate management
- Integrated security headers
- AWS managed security updates

### Security Improvements

1. **Automatic Security Updates**: Amplify manages security patches
2. **Simplified Certificate Management**: No manual certificate renewal
3. **Built-in Security Headers**: Automatic security header configuration
4. **Reduced Attack Surface**: Fewer infrastructure components to secure

## Performance Considerations

### Current Performance

- CloudFront global edge locations
- Custom cache policies
- Optimized asset delivery
- Manual cache invalidation

### Amplify Performance

- Built-in global CDN
- Automatic cache optimization
- Intelligent asset compression
- Automatic cache invalidation

### Performance Expectations

- **Similar or better global performance**
- **Faster deployment times** (no manual invalidation)
- **Improved build times** (Amplify build optimization)
- **Better cache management** (automatic optimization)

## Monitoring and Observability

### Current Monitoring

- CloudWatch metrics for S3 and CloudFront
- Custom dashboards
- Manual log analysis
- Cost monitoring through billing

### Amplify Monitoring

- Built-in deployment monitoring
- Automatic build logs
- Performance metrics
- Cost tracking through Amplify console

### Monitoring Strategy

1. **Build Monitoring**: Track build success/failure rates
2. **Performance Monitoring**: Monitor page load times and availability
3. **Cost Monitoring**: Track monthly Amplify costs
4. **Error Monitoring**: Monitor application errors and build failures

## Rollback Plan

### Immediate Rollback

If critical issues are discovered immediately after migration:

1. **DNS Rollback**: Revert DNS records to previous CloudFront distribution
2. **Emergency Deployment**: Redeploy previous S3 + CloudFront infrastructure
3. **Traffic Restoration**: Verify traffic restoration to previous setup

### Long-term Rollback

If issues are discovered after extended use:

1. **Infrastructure Recreation**: Recreate S3 + CloudFront infrastructure
2. **Data Migration**: Migrate any new content back to S3
3. **DNS Migration**: Update DNS records back to CloudFront
4. **Amplify Cleanup**: Remove Amplify resources

### Rollback Testing

- Document complete rollback procedures
- Test rollback process in development environment
- Maintain backup of previous infrastructure configuration
- Establish rollback decision criteria and timeline