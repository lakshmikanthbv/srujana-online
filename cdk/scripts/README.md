# CDK Deployment Scripts

This directory contains comprehensive deployment and management scripts for the SrujanaOnline CDK infrastructure.

## Scripts Overview

### 🚀 Main Deployment Script
- **`deploy.sh`** - Enhanced deployment script with error handling, validation, and rollback capabilities

### ⚙️ Configuration Management
- **`config-manager.sh`** - Environment-specific configuration management
- **`validate-deployment.sh`** - Pre-deployment validation and readiness checks

### 🧪 Testing and Validation
- **`post-deployment-test.sh`** - Comprehensive post-deployment testing
- **`cdk-helpers.sh`** - Utility functions for monitoring and management

## Quick Start

### 1. Prerequisites
```bash
# Ensure you have the required tools
node --version    # >= 18.0.0
npm --version     # >= 8.0.0
aws --version     # >= 2.0.0

# Configure AWS credentials
aws configure
```

### 2. Environment Setup
```bash
# Set required environment variables
export AWS_REGION="ap-south-1"
export JWT_SECRET="your-super-secret-jwt-key-at-least-32-characters"

# Optional environment variables
export DOMAIN_NAME="yourdomain.com"
export CERTIFICATE_ARN="arn:aws:acm:region:account:certificate/cert-id"
export LOG_LEVEL="info"
```

### 3. Deploy
```bash
# Validate before deployment
npm run validate

# Deploy to production
npm run deploy

# Or deploy to specific environment
npm run deploy:dev
npm run deploy:staging
npm run deploy:prod
```

## Detailed Script Documentation

### deploy.sh

Enhanced deployment script with comprehensive error handling and validation.

#### Features
- ✅ Pre-deployment validation
- ✅ Environment variable validation
- ✅ AWS permissions checking
- ✅ CDK bootstrap validation
- ✅ Automatic rollback on failure
- ✅ Post-deployment testing
- ✅ Detailed logging and progress tracking

#### Usage
```bash
# Basic deployment
./scripts/deploy.sh deploy

# Dry run (show what would be deployed)
DRY_RUN=true ./scripts/deploy.sh deploy

# Deploy with debug logging
DEBUG=true ./scripts/deploy.sh deploy

# Skip tests during deployment
SKIP_TESTS=true ./scripts/deploy.sh deploy

# Deploy specific environment
ENVIRONMENT=staging ./scripts/deploy.sh deploy

# Other commands
./scripts/deploy.sh destroy    # Destroy all stacks
./scripts/deploy.sh diff       # Show infrastructure differences
./scripts/deploy.sh synth      # Generate CloudFormation templates
./scripts/deploy.sh bootstrap  # Bootstrap CDK environment
./scripts/deploy.sh validate   # Validate setup only
./scripts/deploy.sh test       # Run tests only
```

#### Environment Variables
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `AWS_REGION` | ✅ | - | AWS region for DynamoDB |
| `JWT_SECRET` | ✅ | - | JWT signing secret (min 32 chars) |
| `ENVIRONMENT` | ❌ | `prod` | Deployment environment |
| `REGION` | ❌ | `ap-south-1` | AWS region |
| `DOMAIN_NAME` | ❌ | - | Custom domain name |
| `CERTIFICATE_ARN` | ❌ | - | SSL certificate ARN |
| `LOG_LEVEL` | ❌ | - | Application log level |
| `SKIP_TESTS` | ❌ | `false` | Skip running tests |
| `SKIP_VALIDATION` | ❌ | `false` | Skip pre-deployment validation |
| `DRY_RUN` | ❌ | `false` | Show deployment plan only |
| `ROLLBACK_ON_FAILURE` | ❌ | `true` | Enable automatic rollback |
| `DEBUG` | ❌ | `false` | Enable debug logging |

### config-manager.sh

Manages environment-specific configurations and CDK context.

#### Usage
```bash
# Generate configuration for environment
./scripts/config-manager.sh generate prod
./scripts/config-manager.sh generate staging
./scripts/config-manager.sh generate dev

# Show configuration
./scripts/config-manager.sh show prod

# List all configurations
./scripts/config-manager.sh list

# Validate configuration
./scripts/config-manager.sh validate prod

# Set CDK context from configuration
./scripts/config-manager.sh set-context prod
```

#### Configuration Files
Generated configuration files are stored in `config/` directory:
- `config/dev.json` - Development environment
- `config/staging.json` - Staging environment  
- `config/prod.json` - Production environment

### validate-deployment.sh

Comprehensive pre-deployment validation script.

#### Features
- ✅ System dependencies validation
- ✅ AWS configuration and permissions
- ✅ Environment variables validation
- ✅ CDK project structure validation
- ✅ CDK bootstrap validation
- ✅ Existing stacks validation
- ✅ CDK synthesis validation
- ✅ Network connectivity testing

#### Usage
```bash
# Basic validation
./scripts/validate-deployment.sh

# Validate specific environment
./scripts/validate-deployment.sh --environment staging

# Verbose validation
./scripts/validate-deployment.sh --verbose

# Validate with custom region
./scripts/validate-deployment.sh --region us-east-1
```

### post-deployment-test.sh

Comprehensive post-deployment testing script.

#### Features
- ✅ Stack status validation
- ✅ API Gateway functionality testing
- ✅ Lambda function testing
- ✅ S3 bucket accessibility
- ✅ CloudFront distribution testing
- ✅ Website functionality testing
- ✅ Monitoring and logging validation
- ✅ Security configuration testing

#### Usage
```bash
# Basic testing
./scripts/post-deployment-test.sh

# Test specific environment
./scripts/post-deployment-test.sh --environment staging

# Verbose testing
./scripts/post-deployment-test.sh --verbose

# Custom timeout
./scripts/post-deployment-test.sh --timeout 60
```

### cdk-helpers.sh

Utility script for monitoring and managing deployed infrastructure.

#### Usage
```bash
# Show stack status
./scripts/cdk-helpers.sh status

# Show stack outputs
./scripts/cdk-helpers.sh outputs

# Show stack resources
./scripts/cdk-helpers.sh resources backend
./scripts/cdk-helpers.sh resources frontend

# Show Lambda logs
./scripts/cdk-helpers.sh logs

# Show stack events
./scripts/cdk-helpers.sh events backend
./scripts/cdk-helpers.sh events frontend

# Monitor deployment progress
./scripts/cdk-helpers.sh monitor

# Detect configuration drift
./scripts/cdk-helpers.sh drift backend
./scripts/cdk-helpers.sh drift frontend

# Show cost estimation
./scripts/cdk-helpers.sh costs

# Validate setup
./scripts/cdk-helpers.sh validate

# Backup configuration
./scripts/cdk-helpers.sh backup

# Clean up build artifacts
./scripts/cdk-helpers.sh cleanup
```

## NPM Scripts

All scripts are also available as npm scripts for convenience:

### Deployment
```bash
npm run deploy              # Deploy to production
npm run deploy:dry-run      # Show deployment plan
npm run deploy:dev          # Deploy to development
npm run deploy:staging      # Deploy to staging
npm run deploy:prod         # Deploy to production
npm run destroy             # Destroy all stacks
```

### Validation and Testing
```bash
npm run validate            # Pre-deployment validation
npm run validate:verbose    # Verbose validation
npm run test:post-deploy    # Post-deployment testing
npm run test:post-deploy:verbose  # Verbose post-deployment testing
```

### Monitoring and Management
```bash
npm run status              # Show stack status
npm run outputs             # Show stack outputs
npm run logs                # Show Lambda logs
npm run monitor             # Monitor deployment progress
npm run events              # Show stack events
npm run drift               # Detect configuration drift
npm run costs               # Show cost estimation
npm run backup              # Backup configuration
npm run cleanup             # Clean up build artifacts
```

### Configuration Management
```bash
npm run config:generate     # Generate configuration
npm run config:show         # Show configuration
npm run config:list         # List configurations
npm run config:validate     # Validate configuration
```

## Error Handling and Troubleshooting

### Common Issues

#### 1. AWS Credentials Not Configured
```bash
# Error: AWS credentials are not configured
# Solution: Configure AWS credentials
aws configure
# Or set environment variables
export AWS_ACCESS_KEY_ID="your-access-key"
export AWS_SECRET_ACCESS_KEY="your-secret-key"
export AWS_DEFAULT_REGION="ap-south-1"
```

#### 2. CDK Not Bootstrapped
```bash
# Error: CDK bootstrap stack not found
# Solution: Bootstrap CDK
npm run bootstrap
```

#### 3. Environment Variables Missing
```bash
# Error: AWS_REGION environment variable is required
# Solution: Set required environment variables
export AWS_REGION="ap-south-1"
export JWT_SECRET="your-super-secret-jwt-key-at-least-32-characters"
```

#### 4. Stack in Failed State
```bash
# Check stack status
npm run status

# View stack events
npm run events backend
npm run events frontend

# Check logs
npm run logs

# If needed, destroy and redeploy
npm run destroy
npm run deploy
```

### Debugging

#### Enable Debug Logging
```bash
DEBUG=true ./scripts/deploy.sh deploy
```

#### Verbose Validation
```bash
npm run validate:verbose
```

#### Monitor Deployment Progress
```bash
npm run monitor
```

#### Check Recent Events
```bash
npm run events backend
npm run events frontend
```

## Best Practices

### 1. Always Validate Before Deployment
```bash
npm run validate
```

### 2. Use Dry Run for Production
```bash
npm run deploy:dry-run
```

### 3. Test After Deployment
```bash
npm run test:post-deploy
```

### 4. Monitor Deployment Progress
```bash
npm run monitor
```

### 5. Backup Before Major Changes
```bash
npm run backup
```

### 6. Use Environment-Specific Deployments
```bash
npm run deploy:dev      # For development
npm run deploy:staging  # For staging
npm run deploy:prod     # For production
```

## Security Considerations

1. **Environment Variables**: Never commit sensitive environment variables to version control
2. **AWS Credentials**: Use IAM roles when possible, avoid hardcoding credentials
3. **JWT Secrets**: Use strong, randomly generated JWT secrets (minimum 32 characters)
4. **DynamoDB**: Use proper IAM roles and policies for DynamoDB access
5. **HTTPS**: Always use HTTPS in production environments
6. **Access Control**: Implement proper S3 bucket policies and CloudFront security

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review CloudWatch logs: `npm run logs`
3. Check stack events: `npm run events backend` or `npm run events frontend`
4. Validate your setup: `npm run validate:verbose`
5. Review the deployment guide in the main README

## Contributing

When adding new scripts:
1. Follow the existing naming conventions
2. Include comprehensive error handling
3. Add logging with appropriate levels
4. Update this README with documentation
5. Add corresponding npm scripts to package.json
6. Test thoroughly in development environment first