# AWS Amplify GitHub Integration Setup

This document explains how to set up GitHub integration for AWS Amplify hosting.

## Prerequisites

1. **AWS CLI configured** with appropriate permissions
2. **GitHub repository** with your code
3. **GitHub Personal Access Token** with required permissions

## GitHub Personal Access Token Setup

1. Go to [GitHub Settings > Developer settings > Personal access tokens](https://github.com/settings/tokens/new)
2. Click "Generate new token (classic)"
3. Set the following permissions:
   - `repo` - Full control of private repositories
   - `admin:repo_hook` - Full control of repository hooks
4. Copy the generated token (you won't see it again)

## Automated Setup

Run the setup script to configure GitHub integration:

```bash
cd cdk
./scripts/setup-github-integration.sh
```

This script will:
- Validate your AWS CLI configuration
- Prompt for GitHub repository details
- Validate repository access with your token
- Create the GitHub OAuth token secret in AWS Secrets Manager
- Generate environment variables for CDK deployment

## Manual Setup

If you prefer manual setup:

### 1. Create GitHub OAuth Token Secret

```bash
aws secretsmanager create-secret \
    --name "github-oauth-token" \
    --secret-string "your-github-personal-access-token" \
    --description "GitHub OAuth token for Amplify Git integration"
```

### 2. Set Environment Variables

Create a `.env` file in the `cdk` directory:

```bash
# GitHub Integration Configuration
GITHUB_OWNER=your-github-username
GITHUB_REPOSITORY=your-repository-name
```

### 3. Update CDK Configuration

The CDK stack will automatically use these environment variables:
- `GITHUB_OWNER` - Your GitHub username or organization
- `GITHUB_REPOSITORY` - Your repository name

## Build Configuration

The build process is configured in `amplify.yml`:

```yaml
version: 1.0
frontend:
  phases:
    preBuild:
      commands:
        - cd frontend
        - npm ci --cache .npm --prefer-offline
    build:
      commands:
        - npm run build:prod
  artifacts:
    baseDirectory: frontend/dist
    files:
      - '**/*'
  cache:
    paths:
      - frontend/node_modules/**/*
      - frontend/.npm/**/*
```

### Build Features

- **Dependency Caching**: Caches `node_modules` and npm cache for faster builds
- **Production Build**: Uses `npm run build:prod` for optimized production builds
- **Artifact Collection**: Collects all files from `frontend/dist` directory

## Deployment

After setup, deploy the infrastructure:

```bash
cd cdk
npm run deploy:prod
```

## Triggering Builds

Amplify will automatically trigger builds when:
- Code is pushed to the main branch
- Manual build is triggered from AWS Console
- Webhook is triggered

## Monitoring

Monitor your builds through:
- **AWS Amplify Console**: Real-time build logs and status
- **CloudWatch**: Build metrics and logs
- **GitHub**: Commit status checks

## Troubleshooting

### Common Issues

1. **"Repository not found"**
   - Verify repository name and owner
   - Check token permissions
   - Ensure repository is accessible

2. **"Bad credentials"**
   - Verify GitHub token is correct
   - Check token hasn't expired
   - Ensure token has required permissions

3. **Build failures**
   - Check build logs in Amplify Console
   - Verify `package.json` scripts exist
   - Check environment variables

### Build Script Requirements

Ensure your `frontend/package.json` has the required script:

```json
{
  "scripts": {
    "build:prod": "tsc && vite build --mode production"
  }
}
```

## Security Best Practices

1. **Token Security**
   - Store tokens in AWS Secrets Manager
   - Use least-privilege permissions
   - Rotate tokens regularly

2. **Repository Security**
   - Use private repositories for sensitive code
   - Enable branch protection rules
   - Review webhook configurations

3. **Build Security**
   - Validate build artifacts
   - Monitor build logs for anomalies
   - Use environment-specific configurations