import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { StackConfig } from './backend-stack';
import { StaticWebsite } from './constructs/static-website';

export interface FrontendStackProps extends cdk.StackProps {
  config: StackConfig;
  apiUrl: string;
}

export class FrontendStack extends cdk.Stack {
  public readonly websiteUrl: string;
  public readonly distributionId: string;
  public readonly bucket: s3.Bucket;
  public readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: FrontendStackProps) {
    super(scope, id, props);

    const { config, apiUrl } = props;

    // Static website construct with simplified configuration
    const staticWebsite = new StaticWebsite(this, 'SrujanaOnlineWebsite', {
      bucketName: `srujana-frontend-${config.environment}-${this.account}`,
      environment: config.environment,
      domainName: config.domainName,
      certificateArn: config.certificateArn,
      apiUrl: apiUrl,
      // Simplified bucket configuration
      bucketConfig: {
        versioned: false,
        serverAccessLogging: false
      },
      // Simplified CloudFront configuration
      cloudfrontConfig: {
        priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
        httpVersion: cloudfront.HttpVersion.HTTP2,
        additionalBehaviors: {},
        // Error responses for SPA routing - essential for React Router
        errorResponses: [{
          httpStatus: 404,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(1)
        }, {
          httpStatus: 403,
          responseHttpStatus: 200,
          responsePagePath: '/index.html',
          ttl: cdk.Duration.minutes(1)
        }]
      },
      // Disable complex monitoring
      monitoringConfig: {
        enableBasicLogs: false
      }
    });

    this.websiteUrl = staticWebsite.websiteUrl;
    this.distributionId = staticWebsite.distributionId;
    this.bucket = staticWebsite.bucket;
    this.distribution = staticWebsite.distribution;

    // Outputs
    new cdk.CfnOutput(this, 'WebsiteUrl', {
      value: this.websiteUrl,
      description: 'CloudFront Distribution URL',
      exportName: `${id}-WebsiteUrl`
    });

    new cdk.CfnOutput(this, 'DistributionId', {
      value: this.distributionId,
      description: 'CloudFront Distribution ID for cache invalidation',
      exportName: `${id}-DistributionId`
    });

    new cdk.CfnOutput(this, 'ApiUrl', {
      value: apiUrl,
      description: 'Backend API URL for frontend configuration',
      exportName: `${id}-ApiUrl`
    });

    new cdk.CfnOutput(this, 'S3BucketName', {
      value: staticWebsite.bucketName,
      description: 'S3 Bucket for frontend hosting',
      exportName: `${id}-S3BucketName`
    });

    new cdk.CfnOutput(this, 'CustomDomainUrl', {
      value: config.domainName ? `https://${config.domainName}` : 'Not configured',
      description: 'Custom domain URL (if configured)',
      exportName: `${id}-CustomDomainUrl`
    });
  }
}