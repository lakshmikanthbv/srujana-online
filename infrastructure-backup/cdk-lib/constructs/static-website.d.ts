import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as iam from 'aws-cdk-lib/aws-iam';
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
export declare class StaticWebsite extends Construct {
    /** The S3 bucket hosting the static website files */
    readonly bucket: s3.Bucket;
    /** The CloudFront distribution for content delivery */
    readonly distribution: cloudfront.Distribution;
    /** The website URL (custom domain or CloudFront domain) */
    readonly websiteUrl: string;
    /** The CloudFront distribution ID for cache invalidation */
    readonly distributionId: string;
    /** The S3 bucket name */
    readonly bucketName: string;
    /** The Origin Access Identity for secure CloudFront access */
    readonly originAccessIdentity: cloudfront.OriginAccessIdentity;
    /** The cache policy for the CloudFront distribution */
    readonly cachePolicy: cloudfront.ICachePolicy;
    /** The response headers policy for security headers */
    readonly responseHeadersPolicy: cloudfront.IResponseHeadersPolicy;
    constructor(scope: Construct, id: string, props: StaticWebsiteProps);
    private createRoute53Record;
    private createInvalidationResource;
    /**
     * Create a cache invalidation for deployment
     * This method can be called from deployment scripts
     */
    createInvalidation(paths?: string[]): cr.AwsCustomResource;
    /**
     * Grant permissions to a principal to invalidate the CloudFront distribution
     */
    grantInvalidate(grantee: iam.IGrantable): iam.Grant;
    /**
     * Validates the construct properties
     * @param props - Properties to validate
     * @throws Error if validation fails
     */
    private validateProps;
    /**
     * Gets default lifecycle rules based on environment
     * @param environment - The deployment environment
     * @returns Array of lifecycle rules
     */
    private getDefaultLifecycleRules;
    /**
     * Gets default error responses for SPA routing
     * @returns Array of error responses
     */
    private getDefaultErrorResponses;
    /**
     * Adds a custom behavior to the CloudFront distribution
     * @param pathPattern - The path pattern for the behavior
     * @param behaviorOptions - The behavior configuration
     */
    addBehavior(pathPattern: string, behaviorOptions: cloudfront.BehaviorOptions): void;
    /**
     * Gets the CloudFront distribution domain name
     * @returns The CloudFront domain name
     */
    getDistributionDomainName(): string;
    /**
     * Gets the effective website URL (custom domain or CloudFront domain)
     * @returns The website URL
     */
    getWebsiteUrl(): string;
    /**
     * Creates a deployment user with permissions to upload files and invalidate cache
     * @param userName - Name for the deployment user
     * @returns The created IAM user
     */
    createDeploymentUser(userName: string): iam.User;
}
