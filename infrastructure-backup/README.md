# Infrastructure Backup - AWS Amplify Migration

This directory contains a complete backup of the current S3 + CloudFront infrastructure before migrating to AWS Amplify Hosting.

## Backup Contents

### 1. CloudFormation Stack Configurations
- `backend-stack-template.json` - Current backend stack CloudFormation template
- `frontend-stack-template.json` - Current frontend stack CloudFormation template
- `backend-stack-outputs.json` - Current backend stack outputs
- `frontend-stack-outputs.json` - Current frontend stack outputs
- `backend-stack-resources.json` - Current backend stack resources
- `frontend-stack-resources.json` - Current frontend stack resources

### 2. CDK Infrastructure Code
- `cdk-lib/` - Complete CDK library code backup
- `cdk-bin/` - CDK application entry points
- `cdk-config/` - CDK configuration files
- `cdk-scripts/` - Deployment and helper scripts

### 3. Environment Configuration
- `environment-configs/` - All environment configuration files
- `deployment-scripts/` - Current deployment scripts

### 4. Custom Domain and SSL Configuration
- `domain-config.json` - Current custom domain settings (if configured)
- `ssl-certificate-info.json` - SSL certificate information

## Restoration Instructions

If you need to restore the previous S3 + CloudFront infrastructure:

1. **Restore CDK Code:**
   ```bash
   cp -r infrastructure-backup/cdk-lib/* cdk/lib/
   cp -r infrastructure-backup/cdk-bin/* cdk/bin/
   cp -r infrastructure-backup/cdk-config/* cdk/
   cp -r infrastructure-backup/cdk-scripts/* cdk/scripts/
   ```

2. **Restore Environment Configuration:**
   ```bash
   cp infrastructure-backup/environment-configs/.env.production cdk/.env.production
   cp infrastructure-backup/environment-configs/.env.example cdk/.env.example
   ```

3. **Deploy Previous Infrastructure:**
   ```bash
   cd cdk
   npm install
   npm run build
   cdk deploy --all
   ```

## Migration Information

- **Backup Date:** $(date)
- **Current Stack Names:**
  - Backend: SrujanaOnlineBackendStackV2
  - Frontend: SrujanaOnlineFrontendStackV2
- **AWS Region:** ap-south-1
- **AWS Account:** $(aws sts get-caller-identity --query Account --output text 2>/dev/null || echo "Unknown")

## Important Notes

- This backup was created before migrating to AWS Amplify Hosting
- The StaticWebsite construct will be replaced with Amplify configuration
- Custom domain configuration may need to be reconfigured after restoration
- Ensure all environment variables are properly set before restoration