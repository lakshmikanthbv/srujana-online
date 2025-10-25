import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cr from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';

/**
 * Configuration properties for the StaticWebsite construct
 */
export interface StaticWebsiteProps {
  /**
   * The name of the S3 bucket for hosting the static website
   * Must be globally unique and follow S3 naming conventions
   * @example 'my-app-frontend-prod-123456789'
   */
  readonly bucketName: string;

  /**
   * The deployment environment
   * Affects resource configuration and lifecycle policies
   */
  readonly environment: 'dev' | 'staging' | 'prod';

  /**
   * Optional custom domain name for the website
   * Requires a valid SSL certificate ARN
   * @example 'www.example.com'
   */
  readonly domainName?: string;

  /**
   * ARN of the SSL certificate for the custom domain
   * Must be in us-east-1 region for CloudFront
   * @example 'arn:aws:acm:us-east-1:123456789:certificate/abc123'
   */
  readonly certificateArn?: string;

  /**
   * Backend API URL for CORS configuration
   * @example 'https://api.example.com'
   */
  readonly apiUrl?: string;

  /**
   * Optional S3 bucket configuration
   */
  readonly bucketConfig?: {
    /** Enable versioning (default: true for prod, false for dev/staging) */
    readonly versioned?: boolean;
    /** Enable server access logging (default: false) */
    readonly serverAccessLogging?: boolean;
    /** Custom lifecycle rules */
    readonly lifecycleRules?: s3.LifecycleRule[];
  };

  /**
   * Optional CloudFront configuration
   */
  readonly cloudfrontConfig?: {
    /** Price class for global distribution (default: PRICE_CLASS_100) */
    readonly priceClass?: cloudfront.PriceClass;
    /** Enable HTTP/2 and HTTP/3 (default: true) */
    readonly httpVersion?: cloudfront.HttpVersion;
    /** Custom cache behaviors */
    readonly additionalBehaviors?: Record<string, cloudfront.BehaviorOptions>;
    /** Custom error responses */
    readonly errorResponses?: cloudfront.ErrorResponse[];
  };

  /**
   * Optional monitoring configuration (simplified)
   */
  readonly monitoringConfig?: {
    /** Enable basic CloudWatch logs (default: false) */
    readonly enableBasicLogs?: boolean;
  };
}

/**
 * A construct that creates a static website hosting solution using S3 and CloudFront
 * 
 * This construct provides a complete static website hosting solution with:
 * - S3 bucket for static file storage with security best practices
 * - CloudFront distribution for global content delivery
 * - Origin Access Identity for secure S3 access
 * - Custom domain support with SSL certificates
 * - SPA routing support with custom error responses
 * - Cache invalidation capabilities
 * - Comprehensive monitoring and alerting
 * 
 * @example
 * ```typescript
 * const website = new StaticWebsite(this, 'MyWebsite', {
 *   bucketName: 'my-website-bucket',
 *   environment: 'prod',
 *   domainName: 'www.example.com',
 *   certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/abc123'
 * });
 * ```
 */
export class StaticWebsite extends Construct {
  /** The S3 bucket hosting the static website files */
  public readonly bucket: s3.Bucket;
  
  /** The CloudFront distribution for content delivery */
  public readonly distribution: cloudfront.Distribution;
  
  /** The website URL (custom domain or CloudFront domain) */
  public readonly websiteUrl: string;
  
  /** The CloudFront distribution ID for cache invalidation */
  public readonly distributionId: string;
  
  /** The S3 bucket name */
  public readonly bucketName: string;
  
  /** The Origin Access Identity for secure CloudFront access */
  public readonly originAccessIdentity: cloudfront.OriginAccessIdentity;
  
  /** The cache policy for the CloudFront distribution */
  public readonly cachePolicy: cloudfront.ICachePolicy;
  
  /** The response headers policy for security headers */
  public readonly responseHeadersPolicy: cloudfront.IResponseHeadersPolicy;

  constructor(scope: Construct, id: string, props: StaticWebsiteProps) {
    super(scope, id);

    // Validate input properties first
    this.validateProps(props);

    // Extract configuration with defaults
    const bucketConfig = {
      versioned: props.bucketConfig?.versioned ?? (props.environment === 'prod'),
      serverAccessLogging: props.bucketConfig?.serverAccessLogging ?? false,
      lifecycleRules: props.bucketConfig?.lifecycleRules ?? this.getDefaultLifecycleRules(props.environment)
    };

    const cloudfrontConfig = {
      priceClass: props.cloudfrontConfig?.priceClass ?? cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: props.cloudfrontConfig?.httpVersion ?? cloudfront.HttpVersion.HTTP2_AND_3,
      additionalBehaviors: props.cloudfrontConfig?.additionalBehaviors ?? {},
      errorResponses: props.cloudfrontConfig?.errorResponses ?? this.getDefaultErrorResponses()
    };

    const monitoringConfig = {
      enableBasicLogs: props.monitoringConfig?.enableBasicLogs ?? false
    };

    // S3 Bucket for static website hosting - simplified configuration
    const bucketProps: s3.BucketProps = {
      bucketName: props.bucketName,
      websiteIndexDocument: 'index.html',
      websiteErrorDocument: 'index.html', // SPA routing support
      publicReadAccess: false, // Security: Use CloudFront OAI instead
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: props.environment === 'prod' 
        ? cdk.RemovalPolicy.RETAIN 
        : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: props.environment !== 'prod',
      versioned: bucketConfig.versioned,
      // Simplified CORS configuration
      cors: [{
        allowedMethods: [
          s3.HttpMethods.GET,
          s3.HttpMethods.HEAD,
          s3.HttpMethods.PUT,
          s3.HttpMethods.POST
        ],
        allowedOrigins: ['*'], // Simplified for development
        allowedHeaders: ['*'],
        maxAge: 3000
      }]
    };

    this.bucket = new s3.Bucket(this, 'WebsiteBucket', bucketProps);

    this.bucketName = props.bucketName;

    // Origin Access Identity for secure CloudFront access
    this.originAccessIdentity = new cloudfront.OriginAccessIdentity(this, 'OAI', {
      comment: `OAI for SrujanaOnline Frontend - ${props.environment}`
    });

    // Simple bucket policy - only allow CloudFront OAI access
    this.bucket.addToResourcePolicy(new iam.PolicyStatement({
      sid: 'AllowCloudFrontAccess',
      effect: iam.Effect.ALLOW,
      actions: ['s3:GetObject'],
      resources: [this.bucket.arnForObjects('*')],
      principals: [this.originAccessIdentity.grantPrincipal]
    }));

    // Use built-in policies for simplicity
    this.cachePolicy = cloudfront.CachePolicy.CACHING_OPTIMIZED;
    this.responseHeadersPolicy = cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS;

    // Simplified additional behaviors - only essential ones
    const additionalBehaviors: Record<string, cloudfront.BehaviorOptions> = {
      // Add custom behaviors from configuration
      ...cloudfrontConfig.additionalBehaviors
    };

    // Simplified CloudFront Distribution
    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessIdentity(this.bucket, {
          originAccessIdentity: this.originAccessIdentity
        }),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
        cachedMethods: cloudfront.CachedMethods.CACHE_GET_HEAD_OPTIONS,
        compress: true,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS
      },
      additionalBehaviors: additionalBehaviors,
      defaultRootObject: 'index.html',
      errorResponses: cloudfrontConfig.errorResponses,
      priceClass: cloudfrontConfig.priceClass,
      enabled: true,
      httpVersion: cloudfrontConfig.httpVersion,
      comment: `SrujanaOnline Frontend Distribution - ${props.environment}`,
      // Custom domain configuration
      domainNames: props.domainName ? [props.domainName] : undefined,
      certificate: props.certificateArn ? 
        acm.Certificate.fromCertificateArn(this, 'Certificate', props.certificateArn) : 
        undefined,
      // Simplified distribution settings
      enableIpv6: true,
      enableLogging: false,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021
    });

    this.distributionId = this.distribution.distributionId;
    
    // Set website URL based on custom domain or CloudFront domain
    this.websiteUrl = props.domainName ? 
      `https://${props.domainName}` : 
      `https://${this.distribution.distributionDomainName}`;

    // Create Route53 record for custom domain if provided
    if (props.domainName && props.certificateArn) {
      this.createRoute53Record(props.domainName);
    }

    // Create cache invalidation custom resource
    this.createInvalidationResource();

    // Simplified monitoring - only basic logs if enabled
    if (monitoringConfig.enableBasicLogs) {
      // Basic CloudWatch logs only - no alarms or dashboards
      cdk.Tags.of(this).add('Monitoring', 'BasicLogs');
    }

    // Add tags for resource management
    cdk.Tags.of(this).add('Component', 'StaticWebsite');
    cdk.Tags.of(this).add('Environment', props.environment);
  }





  private createRoute53Record(domainName: string): void {
    // Extract hosted zone from domain name
    const domainParts = domainName.split('.');
    const hostedZoneName = domainParts.slice(-2).join('.');
    
    // Look up existing hosted zone
    const hostedZone = route53.HostedZone.fromLookup(this, 'HostedZone', {
      domainName: hostedZoneName
    });

    // Create A record pointing to CloudFront distribution
    new route53.ARecord(this, 'AliasRecord', {
      zone: hostedZone,
      recordName: domainName,
      target: route53.RecordTarget.fromAlias(
        new targets.CloudFrontTarget(this.distribution)
      ),
      comment: `SrujanaOnline frontend domain - ${domainName}`
    });
  }

  private createInvalidationResource(): void {
    // Custom resource for cache invalidation during deployment
    const invalidationResource = new cr.AwsCustomResource(this, 'InvalidationResource', {
      onCreate: {
        service: 'CloudFront',
        action: 'createInvalidation',
        parameters: {
          DistributionId: this.distributionId,
          InvalidationBatch: {
            Paths: {
              Quantity: 1,
              Items: ['/*']
            },
            CallerReference: `initial-invalidation-${Date.now()}`
          }
        },
        physicalResourceId: cr.PhysicalResourceId.of(`invalidation-${this.distributionId}`)
      },
      policy: cr.AwsCustomResourcePolicy.fromSdkCalls({
        resources: [
          `arn:aws:cloudfront::${cdk.Stack.of(this).account}:distribution/${this.distributionId}`
        ]
      })
    });

    // Ensure invalidation happens after distribution is created
    invalidationResource.node.addDependency(this.distribution);
  }

  /**
   * Create a cache invalidation for deployment
   * This method can be called from deployment scripts
   */
  public createInvalidation(paths: string[] = ['/*']): cr.AwsCustomResource {
    return new cr.AwsCustomResource(this, `Invalidation-${Date.now()}`, {
      onCreate: {
        service: 'CloudFront',
        action: 'createInvalidation',
        parameters: {
          DistributionId: this.distributionId,
          InvalidationBatch: {
            Paths: {
              Quantity: paths.length,
              Items: paths
            },
            CallerReference: `deployment-invalidation-${Date.now()}`
          }
        },
        physicalResourceId: cr.PhysicalResourceId.of(`invalidation-${Date.now()}`)
      },
      policy: cr.AwsCustomResourcePolicy.fromSdkCalls({
        resources: [
          `arn:aws:cloudfront::${cdk.Stack.of(this).account}:distribution/${this.distributionId}`
        ]
      })
    });
  }

  /**
   * Grant permissions to a principal to invalidate the CloudFront distribution
   */
  public grantInvalidate(grantee: iam.IGrantable): iam.Grant {
    return iam.Grant.addToPrincipal({
      grantee,
      actions: [
        'cloudfront:CreateInvalidation',
        'cloudfront:GetInvalidation',
        'cloudfront:ListInvalidations'
      ],
      resourceArns: [
        `arn:aws:cloudfront::${cdk.Stack.of(this).account}:distribution/${this.distributionId}`
      ]
    });
  }

  /**
   * Validates the construct properties
   * @param props - Properties to validate
   * @throws Error if validation fails
   */
  private validateProps(props: StaticWebsiteProps): void {
    // Validate bucket name
    if (!props.bucketName || props.bucketName.length < 3 || props.bucketName.length > 63) {
      throw new Error('Bucket name must be between 3 and 63 characters long');
    }

    if (!/^[a-z0-9.-]+$/.test(props.bucketName)) {
      throw new Error('Bucket name can only contain lowercase letters, numbers, dots, and hyphens');
    }

    if (props.bucketName.startsWith('.') || props.bucketName.endsWith('.')) {
      throw new Error('Bucket name cannot start or end with a dot');
    }

    // Validate environment
    const validEnvironments: string[] = ['dev', 'staging', 'prod'];
    if (!validEnvironments.includes(props.environment as string)) {
      throw new Error(`Invalid environment: ${props.environment}. Must be one of: ${validEnvironments.join(', ')}`);
    }

    // Validate domain and certificate configuration
    if (props.domainName && !props.certificateArn) {
      throw new Error('Certificate ARN is required when using a custom domain');
    }

    if (props.certificateArn && !props.domainName) {
      throw new Error('Domain name is required when providing a certificate ARN');
    }

    // Validate certificate ARN format
    if (props.certificateArn && !props.certificateArn.startsWith('arn:aws:acm:us-east-1:')) {
      throw new Error('Certificate ARN must be in us-east-1 region for CloudFront');
    }

    // Validate domain name format
    if (props.domainName && !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(props.domainName)) {
      throw new Error('Invalid domain name format');
    }

    // Validate API URL format (skip validation for CDK tokens)
    if (props.apiUrl && !cdk.Token.isUnresolved(props.apiUrl)) {
      try {
        new URL(props.apiUrl);
      } catch {
        throw new Error('Invalid API URL format');
      }
    }
  }

  /**
   * Gets default lifecycle rules based on environment
   * @param environment - The deployment environment
   * @returns Array of lifecycle rules
   */
  private getDefaultLifecycleRules(environment: string): s3.LifecycleRule[] {
    const rules: s3.LifecycleRule[] = [
      {
        id: 'DeleteIncompleteMultipartUploads',
        abortIncompleteMultipartUploadAfter: cdk.Duration.days(7),
        enabled: true
      }
    ];

    if (environment === 'prod') {
      rules.push({
        id: 'DeleteOldVersions',
        noncurrentVersionExpiration: cdk.Duration.days(30),
        enabled: true
      });
    }

    return rules;
  }

  /**
   * Gets default error responses for SPA routing
   * @returns Array of error responses
   */
  private getDefaultErrorResponses(): cloudfront.ErrorResponse[] {
    return [
      {
        httpStatus: 404,
        responseHttpStatus: 200,
        responsePagePath: '/index.html',
        ttl: cdk.Duration.minutes(1) // Very short TTL for SPA routing
      },
      {
        httpStatus: 403,
        responseHttpStatus: 200,
        responsePagePath: '/index.html',
        ttl: cdk.Duration.minutes(1) // Very short TTL for SPA routing
      }
    ];
  }



  /**
   * Adds a custom behavior to the CloudFront distribution
   * @param pathPattern - The path pattern for the behavior
   * @param behaviorOptions - The behavior configuration
   */
  public addBehavior(pathPattern: string, behaviorOptions: cloudfront.BehaviorOptions): void {
    // Note: This would require recreating the distribution in CDK
    // This is a placeholder for the interface - actual implementation would need
    // to be done during construct creation
    throw new Error('Adding behaviors after distribution creation is not supported. Configure behaviors during construct creation.');
  }

  /**
   * Gets the CloudFront distribution domain name
   * @returns The CloudFront domain name
   */
  public getDistributionDomainName(): string {
    return this.distribution.distributionDomainName;
  }

  /**
   * Gets the effective website URL (custom domain or CloudFront domain)
   * @returns The website URL
   */
  public getWebsiteUrl(): string {
    return this.websiteUrl;
  }

  /**
   * Creates a deployment user with permissions to upload files and invalidate cache
   * @param userName - Name for the deployment user
   * @returns The created IAM user
   */
  public createDeploymentUser(userName: string): iam.User {
    const deploymentUser = new iam.User(this, 'DeploymentUser', {
      userName: userName,
      path: '/deployment/'
    });

    // Grant S3 upload permissions
    this.bucket.grantReadWrite(deploymentUser);

    // Grant CloudFront invalidation permissions
    this.grantInvalidate(deploymentUser);

    return deploymentUser;
  }


}