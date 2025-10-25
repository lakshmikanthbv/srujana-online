# SrujanaOnline CDK Infrastructure

This CDK project defines the AWS infrastructure for SrujanaOnline, a music streaming application. The infrastructure is deployed to the Mumbai (ap-south-1) region and consists of separate backend and frontend stacks.

## Architecture Overview

- **Backend Stack**: Lambda function, API Gateway, S3 bucket for lyrics storage, IAM roles
- **Frontend Stack**: S3 bucket for static hosting, CloudFront distribution for global CDN
- **Region**: ap-south-1 (Mumbai)
- **Environment**: Production-ready with proper security and monitoring

## Prerequisites

1. **AWS CLI** configured with appropriate permissions
2. **Node.js** (version 18 or later)
3. **AWS CDK** (installed via npm)
4. **Environment Variables** (see .env.example)

## Quick Start

1. **Clone and Setup**
   ```bash
   cd SrujanaOnline/cdk
   npm install
   ```

2. **Configure Environment**
   ```bash
   cp .env.example .env
   # Edit .env with your values
   ```

3. **Deploy Infrastructure**
   ```bash
   ./scripts/deploy.sh
   ```

## Environment Configuration

Copy `.env.example` to `.env` and configure:

```bash
# Required
MONGODB_URI=mongodb+srv://...
JWT_SECRET=your-secret-key

# Optional
DOMAIN_NAME=your-domain.com
CERTIFICATE_ARN=arn:aws:acm:...
```

## Project Structure

```
cdk/
├── bin/
│   └── srujana-online.ts      # CDK App entry point
├── lib/
│   ├── backend-stack.ts       # Backend infrastructure
│   ├── frontend-stack.ts      # Frontend infrastructure
│   └── constructs/
│       ├── lambda-api.ts      # Lambda + API Gateway
│       └── static-website.ts  # S3 + CloudFront
├── test/                      # Unit tests
├── scripts/
│   └── deploy.sh             # Deployment script
└── cdk.json                  # CDK configuration
```

## Deployment Commands

### Using the Deployment Script (Recommended)
```bash
# Deploy all stacks
./scripts/deploy.sh

# Show differences
./scripts/deploy.sh diff

# Destroy all stacks
./scripts/deploy.sh destroy

# Bootstrap CDK
./scripts/deploy.sh bootstrap
```

### Using CDK CLI Directly
```bash
# Bootstrap (one-time setup)
npx cdk bootstrap aws://ACCOUNT/ap-south-1

# Deploy all stacks
npx cdk deploy --all

# Deploy specific stack
npx cdk deploy SrujanaOnlineBackendStack

# Show differences
npx cdk diff

# Destroy all stacks
npx cdk destroy --all
```

## Development Commands

```bash
# Build TypeScript
npm run build

# Watch for changes
npm run watch

# Run tests
npm test

# Synthesize CloudFormation
npx cdk synth
```

## Stack Outputs

After deployment, you'll get important URLs and resource names:

**Backend Stack:**
- API Gateway URL
- S3 Bucket Name for lyrics

**Frontend Stack:**
- CloudFront Distribution URL
- S3 Bucket Name for frontend

## Testing

The project includes comprehensive unit tests:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test -- --watch
```

## Security Features

- **IAM Roles**: Least privilege access
- **S3 Security**: Block public access, encryption enabled
- **API Gateway**: CORS configured, throttling enabled
- **CloudFront**: HTTPS redirect, origin access identity

## Monitoring

- **CloudWatch Logs**: Automatic log group creation
- **API Gateway Metrics**: Request/error metrics enabled
- **Lambda Monitoring**: Built-in CloudWatch integration

## Troubleshooting

### Common Issues

1. **Bootstrap Required**
   ```bash
   npx cdk bootstrap aws://ACCOUNT/ap-south-1
   ```

2. **Environment Variables Missing**
   - Ensure `.env` file is configured
   - Check required variables: `MONGODB_URI`, `JWT_SECRET`

3. **AWS Permissions**
   - Ensure AWS CLI is configured
   - Verify IAM permissions for CDK deployment

4. **Region Issues**
   - All resources are deployed to ap-south-1
   - Ensure AWS CLI default region matches

### Useful Debug Commands

```bash
# Check AWS configuration
aws sts get-caller-identity

# List CDK stacks
npx cdk list

# Show stack template
npx cdk synth SrujanaOnlineBackendStack

# Check bootstrap status
aws cloudformation describe-stacks --stack-name CDKToolkit --region ap-south-1
```

## Migration from CloudFormation

This CDK project replaces the previous CloudFormation-based deployment. Key improvements:

- **Type Safety**: TypeScript provides compile-time validation
- **Better Error Handling**: Clearer error messages and automatic rollback
- **Reusable Components**: Custom constructs for common patterns
- **Testing**: Comprehensive unit tests for infrastructure
- **Maintainability**: Programmatic infrastructure as code

## Contributing

1. Make changes to the CDK code
2. Run tests: `npm test`
3. Build: `npm run build`
4. Test deployment: `npx cdk diff`
5. Deploy: `./scripts/deploy.sh`

## Support

For issues related to:
- **CDK Deployment**: Check AWS CloudFormation console
- **Lambda Issues**: Check CloudWatch logs
- **API Gateway**: Check API Gateway console logs
- **Frontend**: Check CloudFront and S3 console
