# Custom Domain Setup Guide

This guide explains how to add a custom domain to your Srujana Online production deployment.

## Prerequisites

- Domain name purchased and DNS managed through a provider
- AWS account with Route 53 access (optional but recommended)
- SSL certificate in AWS Certificate Manager (ACM)

## Step 1: Request SSL Certificate

1. **Navigate to AWS Certificate Manager (ACM)**
   - **Important**: Must be in `us-east-1` region for CloudFront compatibility

2. **Request a public certificate**
   ```bash
   aws acm request-certificate \
     --domain-name yourdomain.com \
     --subject-alternative-names www.yourdomain.com \
     --validation-method DNS \
     --region us-east-1
   ```

3. **Validate the certificate**
   - Add the DNS validation records to your domain's DNS settings
   - Wait for validation to complete (can take up to 30 minutes)

## Step 2: Update Environment Configuration

1. **Update backend/.env.production**
   ```bash
   # Add your custom domains to CORS_ORIGIN
   CORS_ORIGIN=https://d19ihxqx7c933d.cloudfront.net,https://yourdomain.com,https://www.yourdomain.com
   ```

2. **Update cdk/.env.production**
   ```bash
   # Add domain configuration
   DOMAIN_NAME=yourdomain.com
   CERTIFICATE_ARN=arn:aws:acm:us-east-1:123456789012:certificate/your-certificate-id
   
   # Update CORS origins
   CORS_ORIGINS=https://d19ihxqx7c933d.cloudfront.net,https://yourdomain.com,https://www.yourdomain.com
   ```

## Step 3: Update CDK Configuration

The CDK stack already supports custom domains. When you provide `DOMAIN_NAME` and `CERTIFICATE_ARN`, it will:

- Configure CloudFront alternate domain names
- Set up Route 53 alias records (if using Route 53)
- Update API Gateway custom domain mapping

## Step 4: Deploy Updated Infrastructure

```bash
# Navigate to CDK directory
cd cdk

# Deploy with updated configuration
cdk deploy --profile production
```

## Step 5: Update DNS Records

If not using Route 53, manually add these DNS records:

1. **A Record (Apex domain)**
   - Name: `@` or `yourdomain.com`
   - Type: `A`
   - Value: CloudFront distribution IP (use ALIAS if supported)

2. **CNAME Record (www subdomain)**
   - Name: `www`
   - Type: `CNAME`
   - Value: CloudFront distribution domain name

## Step 6: Validate Configuration

```bash
# Run environment validation
cd backend
node scripts/validate-production-env.js

# Test domain resolution
nslookup yourdomain.com
nslookup www.yourdomain.com

# Test HTTPS access
curl -I https://yourdomain.com
curl -I https://www.yourdomain.com
```

## Step 7: Update Parameter Store (Optional)

Store the custom domain configuration in AWS Parameter Store:

```bash
aws ssm put-parameter \
  --name "/srujana-online/prod/domain-name" \
  --value "yourdomain.com" \
  --type "String" \
  --description "Custom domain for Srujana Online Production" \
  --region ap-south-1

aws ssm put-parameter \
  --name "/srujana-online/prod/certificate-arn" \
  --value "arn:aws:acm:us-east-1:123456789012:certificate/your-certificate-id" \
  --type "String" \
  --description "SSL certificate ARN for custom domain" \
  --region ap-south-1
```

## Troubleshooting

### Certificate Validation Issues
- Ensure DNS records are added correctly
- Check that the domain is not behind a proxy (like Cloudflare) during validation
- Verify the certificate is in `us-east-1` region

### DNS Propagation
- DNS changes can take up to 48 hours to propagate globally
- Use online DNS propagation checkers to monitor progress
- Test from different locations/networks

### CORS Issues
- Ensure all domain variations are included in `CORS_ORIGIN`
- Include both `https://yourdomain.com` and `https://www.yourdomain.com`
- Clear browser cache after CORS updates

### CloudFront Cache
- CloudFront may cache old responses
- Create an invalidation for `/*` if needed:
  ```bash
  aws cloudfront create-invalidation \
    --distribution-id YOUR_DISTRIBUTION_ID \
    --paths "/*"
  ```

## Security Considerations

1. **HTTPS Only**: Never allow HTTP traffic in production
2. **HSTS Headers**: Enable HTTP Strict Transport Security
3. **Certificate Monitoring**: Set up alerts for certificate expiration
4. **DNS Security**: Use DNSSEC if supported by your DNS provider

## Cost Implications

- **Route 53 Hosted Zone**: ~$0.50/month per domain
- **Certificate Manager**: Free for AWS services
- **CloudFront**: No additional cost for custom domains
- **DNS Queries**: $0.40 per million queries (Route 53)

## Example Complete Configuration

```bash
# backend/.env.production
CORS_ORIGIN=https://d19ihxqx7c933d.cloudfront.net,https://srujanaonline.com,https://www.srujanaonline.com

# cdk/.env.production
DOMAIN_NAME=srujanaonline.com
CERTIFICATE_ARN=arn:aws:acm:us-east-1:123456789012:certificate/12345678-1234-1234-1234-123456789012
CORS_ORIGINS=https://d19ihxqx7c933d.cloudfront.net,https://srujanaonline.com,https://www.srujanaonline.com
```

This setup provides a professional custom domain while maintaining the flexibility to use the CloudFront URL as a fallback.