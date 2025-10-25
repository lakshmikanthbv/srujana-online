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
exports.StaticWebsite = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const acm = __importStar(require("aws-cdk-lib/aws-certificatemanager"));
const cloudfront = __importStar(require("aws-cdk-lib/aws-cloudfront"));
const origins = __importStar(require("aws-cdk-lib/aws-cloudfront-origins"));
const iam = __importStar(require("aws-cdk-lib/aws-iam"));
const route53 = __importStar(require("aws-cdk-lib/aws-route53"));
const targets = __importStar(require("aws-cdk-lib/aws-route53-targets"));
const s3 = __importStar(require("aws-cdk-lib/aws-s3"));
const cr = __importStar(require("aws-cdk-lib/custom-resources"));
const constructs_1 = require("constructs");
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
class StaticWebsite extends constructs_1.Construct {
    /** The S3 bucket hosting the static website files */
    bucket;
    /** The CloudFront distribution for content delivery */
    distribution;
    /** The website URL (custom domain or CloudFront domain) */
    websiteUrl;
    /** The CloudFront distribution ID for cache invalidation */
    distributionId;
    /** The S3 bucket name */
    bucketName;
    /** The Origin Access Identity for secure CloudFront access */
    originAccessIdentity;
    /** The cache policy for the CloudFront distribution */
    cachePolicy;
    /** The response headers policy for security headers */
    responseHeadersPolicy;
    constructor(scope, id, props) {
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
        const bucketProps = {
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
        const additionalBehaviors = {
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
    createRoute53Record(domainName) {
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
            target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(this.distribution)),
            comment: `SrujanaOnline frontend domain - ${domainName}`
        });
    }
    createInvalidationResource() {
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
    createInvalidation(paths = ['/*']) {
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
    grantInvalidate(grantee) {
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
    validateProps(props) {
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
        const validEnvironments = ['dev', 'staging', 'prod'];
        if (!validEnvironments.includes(props.environment)) {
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
            }
            catch {
                throw new Error('Invalid API URL format');
            }
        }
    }
    /**
     * Gets default lifecycle rules based on environment
     * @param environment - The deployment environment
     * @returns Array of lifecycle rules
     */
    getDefaultLifecycleRules(environment) {
        const rules = [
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
    getDefaultErrorResponses() {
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
    addBehavior(pathPattern, behaviorOptions) {
        // Note: This would require recreating the distribution in CDK
        // This is a placeholder for the interface - actual implementation would need
        // to be done during construct creation
        throw new Error('Adding behaviors after distribution creation is not supported. Configure behaviors during construct creation.');
    }
    /**
     * Gets the CloudFront distribution domain name
     * @returns The CloudFront domain name
     */
    getDistributionDomainName() {
        return this.distribution.distributionDomainName;
    }
    /**
     * Gets the effective website URL (custom domain or CloudFront domain)
     * @returns The website URL
     */
    getWebsiteUrl() {
        return this.websiteUrl;
    }
    /**
     * Creates a deployment user with permissions to upload files and invalidate cache
     * @param userName - Name for the deployment user
     * @returns The created IAM user
     */
    createDeploymentUser(userName) {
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
exports.StaticWebsite = StaticWebsite;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoic3RhdGljLXdlYnNpdGUuanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJzdGF0aWMtd2Vic2l0ZS50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUFBLGlEQUFtQztBQUNuQyx3RUFBMEQ7QUFDMUQsdUVBQXlEO0FBQ3pELDRFQUE4RDtBQUM5RCx5REFBMkM7QUFDM0MsaUVBQW1EO0FBQ25ELHlFQUEyRDtBQUMzRCx1REFBeUM7QUFDekMsaUVBQW1EO0FBQ25ELDJDQUF1QztBQTBFdkM7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztHQXFCRztBQUNILE1BQWEsYUFBYyxTQUFRLHNCQUFTO0lBQzFDLHFEQUFxRDtJQUNyQyxNQUFNLENBQVk7SUFFbEMsdURBQXVEO0lBQ3ZDLFlBQVksQ0FBMEI7SUFFdEQsMkRBQTJEO0lBQzNDLFVBQVUsQ0FBUztJQUVuQyw0REFBNEQ7SUFDNUMsY0FBYyxDQUFTO0lBRXZDLHlCQUF5QjtJQUNULFVBQVUsQ0FBUztJQUVuQyw4REFBOEQ7SUFDOUMsb0JBQW9CLENBQWtDO0lBRXRFLHVEQUF1RDtJQUN2QyxXQUFXLENBQTBCO0lBRXJELHVEQUF1RDtJQUN2QyxxQkFBcUIsQ0FBb0M7SUFFekUsWUFBWSxLQUFnQixFQUFFLEVBQVUsRUFBRSxLQUF5QjtRQUNqRSxLQUFLLENBQUMsS0FBSyxFQUFFLEVBQUUsQ0FBQyxDQUFDO1FBRWpCLGtDQUFrQztRQUNsQyxJQUFJLENBQUMsYUFBYSxDQUFDLEtBQUssQ0FBQyxDQUFDO1FBRTFCLHNDQUFzQztRQUN0QyxNQUFNLFlBQVksR0FBRztZQUNuQixTQUFTLEVBQUUsS0FBSyxDQUFDLFlBQVksRUFBRSxTQUFTLElBQUksQ0FBQyxLQUFLLENBQUMsV0FBVyxLQUFLLE1BQU0sQ0FBQztZQUMxRSxtQkFBbUIsRUFBRSxLQUFLLENBQUMsWUFBWSxFQUFFLG1CQUFtQixJQUFJLEtBQUs7WUFDckUsY0FBYyxFQUFFLEtBQUssQ0FBQyxZQUFZLEVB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LCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgKiBhcyBjZGsgZnJvbSAnYXdzLWNkay1saWInO1xuaW1wb3J0ICogYXMgYWNtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jZXJ0aWZpY2F0ZW1hbmFnZXInO1xuaW1wb3J0ICogYXMgY2xvdWRmcm9udCBmcm9tICdhd3MtY2RrLWxpYi9hd3MtY2xvdWRmcm9udCc7XG5pbXBvcnQgKiBhcyBvcmlnaW5zIGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZGZyb250LW9yaWdpbnMnO1xuaW1wb3J0ICogYXMgaWFtIGZyb20gJ2F3cy1jZGstbGliL2F3cy1pYW0nO1xuaW1wb3J0ICogYXMgcm91dGU1MyBmcm9tICdhd3MtY2RrLWxpYi9hd3Mtcm91dGU1Myc7XG5pbXBvcnQgKiBhcyB0YXJnZXRzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1yb3V0ZTUzLXRhcmdldHMnO1xuaW1wb3J0ICogYXMgczMgZnJvbSAnYXdzLWNkay1saWIvYXdzLXMzJztcbmltcG9ydCAqIGFzIGNyIGZyb20gJ2F3cy1jZGstbGliL2N1c3RvbS1yZXNvdXJjZXMnO1xuaW1wb3J0IHsgQ29uc3RydWN0IH0gZnJvbSAnY29uc3RydWN0cyc7XG5cbi8qKlxuICogQ29uZmlndXJhdGlvbiBwcm9wZXJ0aWVzIGZvciB0aGUgU3RhdGljV2Vic2l0ZSBjb25zdHJ1Y3RcbiAqL1xuZXhwb3J0IGludGVyZmFjZSBTdGF0aWNXZWJzaXRlUHJvcHMge1xuICAvKipcbiAgICogVGhlIG5hbWUgb2YgdGhlIFMzIGJ1Y2tldCBmb3IgaG9zdGluZyB0aGUgc3RhdGljIHdlYnNpdGVcbiAgICogTXVzdCBiZSBnbG9iYWxseSB1bmlxdWUgYW5kIGZvbGxvdyBTMyBuYW1pbmcgY29udmVudGlvbnNcbiAgICogQGV4YW1wbGUgJ215LWFwcC1mcm9udGVuZC1wcm9kLTEyMzQ1Njc4OSdcbiAgICovXG4gIHJlYWRvbmx5IGJ1Y2tldE5hbWU6IHN0cmluZztcblxuICAvKipcbiAgICogVGhlIGRlcGxveW1lbnQgZW52aXJvbm1lbnRcbiAgICogQWZmZWN0cyByZXNvdXJjZSBjb25maWd1cmF0aW9uIGFuZCBsaWZlY3ljbGUgcG9saWNpZXNcbiAgICovXG4gIHJlYWRvbmx5IGVudmlyb25tZW50OiAnZGV2JyB8ICdzdGFnaW5nJyB8ICdwcm9kJztcblxuICAvKipcbiAgICogT3B0aW9uYWwgY3VzdG9tIGRvbWFpbiBuYW1lIGZvciB0aGUgd2Vic2l0ZVxuICAgKiBSZXF1aXJlcyBhIHZhbGlkIFNTTCBjZXJ0aWZpY2F0ZSBBUk5cbiAgICogQGV4YW1wbGUgJ3d3dy5leGFtcGxlLmNvbSdcbiAgICovXG4gIHJlYWRvbmx5IGRvbWFpbk5hbWU/OiBzdHJpbmc7XG5cbiAgLyoqXG4gICAqIEFSTiBvZiB0aGUgU1NMIGNlcnRpZmljYXRlIGZvciB0aGUgY3VzdG9tIGRvbWFpblxuICAgKiBNdXN0IGJlIGluIHVzLWVhc3QtMSByZWdpb24gZm9yIENsb3VkRnJvbnRcbiAgICogQGV4YW1wbGUgJ2Fybjphd3M6YWNtOnVzLWVhc3QtMToxMjM0NTY3ODk6Y2VydGlmaWNhdGUvYWJjMTIzJ1xuICAgKi9cbiAgcmVhZG9ubHkgY2VydGlmaWNhdGVBcm4/OiBzdHJpbmc7XG5cbiAgLyoqXG4gICAqIEJhY2tlbmQgQVBJIFVSTCBmb3IgQ09SUyBjb25maWd1cmF0aW9uXG4gICAqIEBleGFtcGxlICdodHRwczovL2FwaS5leGFtcGxlLmNvbSdcbiAgICovXG4gIHJlYWRvbmx5IGFwaVVybD86IHN0cmluZztcblxuICAvKipcbiAgICogT3B0aW9uYWwgUzMgYnVja2V0IGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHJlYWRvbmx5IGJ1Y2tldENvbmZpZz86IHtcbiAgICAvKiogRW5hYmxlIHZlcnNpb25pbmcgKGRlZmF1bHQ6IHRydWUgZm9yIHByb2QsIGZhbHNlIGZvciBkZXYvc3RhZ2luZykgKi9cbiAgICByZWFkb25seSB2ZXJzaW9uZWQ/OiBib29sZWFuO1xuICAgIC8qKiBFbmFibGUgc2VydmVyIGFjY2VzcyBsb2dnaW5nIChkZWZhdWx0OiBmYWxzZSkgKi9cbiAgICByZWFkb25seSBzZXJ2ZXJBY2Nlc3NMb2dnaW5nPzogYm9vbGVhbjtcbiAgICAvKiogQ3VzdG9tIGxpZmVjeWNsZSBydWxlcyAqL1xuICAgIHJlYWRvbmx5IGxpZmVjeWNsZVJ1bGVzPzogczMuTGlmZWN5Y2xlUnVsZVtdO1xuICB9O1xuXG4gIC8qKlxuICAgKiBPcHRpb25hbCBDbG91ZEZyb250IGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHJlYWRvbmx5IGNsb3VkZnJvbnRDb25maWc/OiB7XG4gICAgLyoqIFByaWNlIGNsYXNzIGZvciBnbG9iYWwgZGlzdHJpYnV0aW9uIChkZWZhdWx0OiBQUklDRV9DTEFTU18xMDApICovXG4gICAgcmVhZG9ubHkgcHJpY2VDbGFzcz86IGNsb3VkZnJvbnQuUHJpY2VDbGFzcztcbiAgICAvKiogRW5hYmxlIEhUVFAvMiBhbmQgSFRUUC8zIChkZWZhdWx0OiB0cnVlKSAqL1xuICAgIHJlYWRvbmx5IGh0dHBWZXJzaW9uPzogY2xvdWRmcm9udC5IdHRwVmVyc2lvbjtcbiAgICAvKiogQ3VzdG9tIGNhY2hlIGJlaGF2aW9ycyAqL1xuICAgIHJlYWRvbmx5IGFkZGl0aW9uYWxCZWhhdmlvcnM/OiBSZWNvcmQ8c3RyaW5nLCBjbG91ZGZyb250LkJlaGF2aW9yT3B0aW9ucz47XG4gICAgLyoqIEN1c3RvbSBlcnJvciByZXNwb25zZXMgKi9cbiAgICByZWFkb25seSBlcnJvclJlc3BvbnNlcz86IGNsb3VkZnJvbnQuRXJyb3JSZXNwb25zZVtdO1xuICB9O1xuXG4gIC8qKlxuICAgKiBPcHRpb25hbCBtb25pdG9yaW5nIGNvbmZpZ3VyYXRpb24gKHNpbXBsaWZpZWQpXG4gICAqL1xuICByZWFkb25seSBtb25pdG9yaW5nQ29uZmlnPzoge1xuICAgIC8qKiBFbmFibGUgYmFzaWMgQ2xvdWRXYXRjaCBsb2dzIChkZWZhdWx0OiBmYWxzZSkgKi9cbiAgICByZWFkb25seSBlbmFibGVCYXNpY0xvZ3M/OiBib29sZWFuO1xuICB9O1xufVxuXG4vKipcbiAqIEEgY29uc3RydWN0IHRoYXQgY3JlYXRlcyBhIHN0YXRpYyB3ZWJzaXRlIGhvc3Rpbmcgc29sdXRpb24gdXNpbmcgUzMgYW5kIENsb3VkRnJvbnRcbiAqIFxuICogVGhpcyBjb25zdHJ1Y3QgcHJvdmlkZXMgYSBjb21wbGV0ZSBzdGF0aWMgd2Vic2l0ZSBob3N0aW5nIHNvbHV0aW9uIHdpdGg6XG4gKiAtIFMzIGJ1Y2tldCBmb3Igc3RhdGljIGZpbGUgc3RvcmFnZSB3aXRoIHNlY3VyaXR5IGJlc3QgcHJhY3RpY2VzXG4gKiAtIENsb3VkRnJvbnQgZGlzdHJpYnV0aW9uIGZvciBnbG9iYWwgY29udGVudCBkZWxpdmVyeVxuICogLSBPcmlnaW4gQWNjZXNzIElkZW50aXR5IGZvciBzZWN1cmUgUzMgYWNjZXNzXG4gKiAtIEN1c3RvbSBkb21haW4gc3VwcG9ydCB3aXRoIFNTTCBjZXJ0aWZpY2F0ZXNcbiAqIC0gU1BBIHJvdXRpbmcgc3VwcG9ydCB3aXRoIGN1c3RvbSBlcnJvciByZXNwb25zZXNcbiAqIC0gQ2FjaGUgaW52YWxpZGF0aW9uIGNhcGFiaWxpdGllc1xuICogLSBDb21wcmVoZW5zaXZlIG1vbml0b3JpbmcgYW5kIGFsZXJ0aW5nXG4gKiBcbiAqIEBleGFtcGxlXG4gKiBgYGB0eXBlc2NyaXB0XG4gKiBjb25zdCB3ZWJzaXRlID0gbmV3IFN0YXRpY1dlYnNpdGUodGhpcywgJ015V2Vic2l0ZScsIHtcbiAqICAgYnVja2V0TmFtZTogJ215LXdlYnNpdGUtYnVja2V0JyxcbiAqICAgZW52aXJvbm1lbnQ6ICdwcm9kJyxcbiAqICAgZG9tYWluTmFtZTogJ3d3dy5leGFtcGxlLmNvbScsXG4gKiAgIGNlcnRpZmljYXRlQXJuOiAnYXJuOmF3czphY206dXMtZWFzdC0xOjEyMzQ1Njc4OTpjZXJ0aWZpY2F0ZS9hYmMxMjMnXG4gKiB9KTtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgU3RhdGljV2Vic2l0ZSBleHRlbmRzIENvbnN0cnVjdCB7XG4gIC8qKiBUaGUgUzMgYnVja2V0IGhvc3RpbmcgdGhlIHN0YXRpYyB3ZWJzaXRlIGZpbGVzICovXG4gIHB1YmxpYyByZWFkb25seSBidWNrZXQ6IHMzLkJ1Y2tldDtcbiAgXG4gIC8qKiBUaGUgQ2xvdWRGcm9udCBkaXN0cmlidXRpb24gZm9yIGNvbnRlbnQgZGVsaXZlcnkgKi9cbiAgcHVibGljIHJlYWRvbmx5IGRpc3RyaWJ1dGlvbjogY2xvdWRmcm9udC5EaXN0cmlidXRpb247XG4gIFxuICAvKiogVGhlIHdlYnNpdGUgVVJMIChjdXN0b20gZG9tYWluIG9yIENsb3VkRnJvbnQgZG9tYWluKSAqL1xuICBwdWJsaWMgcmVhZG9ubHkgd2Vic2l0ZVVybDogc3RyaW5nO1xuICBcbiAgLyoqIFRoZSBDbG91ZEZyb250IGRpc3RyaWJ1dGlvbiBJRCBmb3IgY2FjaGUgaW52YWxpZGF0aW9uICovXG4gIHB1YmxpYyByZWFkb25seSBkaXN0cmlidXRpb25JZDogc3RyaW5nO1xuICBcbiAgLyoqIFRoZSBTMyBidWNrZXQgbmFtZSAqL1xuICBwdWJsaWMgcmVhZG9ubHkgYnVja2V0TmFtZTogc3RyaW5nO1xuICBcbiAgLyoqIFRoZSBPcmlnaW4gQWNjZXNzIElkZW50aXR5IGZvciBzZWN1cmUgQ2xvdWRGcm9udCBhY2Nlc3MgKi9cbiAgcHVibGljIHJlYWRvbmx5IG9yaWdpbkFjY2Vzc0lkZW50aXR5OiBjbG91ZGZyb250Lk9yaWdpbkFjY2Vzc0lkZW50aXR5O1xuICBcbiAgLyoqIFRoZSBjYWNoZSBwb2xpY3kgZm9yIHRoZSBDbG91ZEZyb250IGRpc3RyaWJ1dGlvbiAqL1xuICBwdWJsaWMgcmVhZG9ubHkgY2FjaGVQb2xpY3k6IGNsb3VkZnJvbnQuSUNhY2hlUG9saWN5O1xuICBcbiAgLyoqIFRoZSByZXNwb25zZSBoZWFkZXJzIHBvbGljeSBmb3Igc2VjdXJpdHkgaGVhZGVycyAqL1xuICBwdWJsaWMgcmVhZG9ubHkgcmVzcG9uc2VIZWFkZXJzUG9saWN5OiBjbG91ZGZyb250LklSZXNwb25zZUhlYWRlcnNQb2xpY3k7XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IFN0YXRpY1dlYnNpdGVQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCk7XG5cbiAgICAvLyBWYWxpZGF0ZSBpbnB1dCBwcm9wZXJ0aWVzIGZpcnN0XG4gICAgdGhpcy52YWxpZGF0ZVByb3BzKHByb3BzKTtcblxuICAgIC8vIEV4dHJhY3QgY29uZmlndXJhdGlvbiB3aXRoIGRlZmF1bHRzXG4gICAgY29uc3QgYnVja2V0Q29uZmlnID0ge1xuICAgICAgdmVyc2lvbmVkOiBwcm9wcy5idWNrZXRDb25maWc/LnZlcnNpb25lZCA/PyAocHJvcHMuZW52aXJvbm1lbnQgPT09ICdwcm9kJyksXG4gICAgICBzZXJ2ZXJBY2Nlc3NMb2dnaW5nOiBwcm9wcy5idWNrZXRDb25maWc/LnNlcnZlckFjY2Vzc0xvZ2dpbmcgPz8gZmFsc2UsXG4gICAgICBsaWZlY3ljbGVSdWxlczogcHJvcHMuYnVja2V0Q29uZmlnPy5saWZlY3ljbGVSdWxlcyA/PyB0aGlzLmdldERlZmF1bHRMaWZlY3ljbGVSdWxlcyhwcm9wcy5lbnZpcm9ubWVudClcbiAgICB9O1xuXG4gICAgY29uc3QgY2xvdWRmcm9udENvbmZpZyA9IHtcbiAgICAgIHByaWNlQ2xhc3M6IHByb3BzLmNsb3VkZnJvbnRDb25maWc/LnByaWNlQ2xhc3MgPz8gY2xvdWRmcm9udC5QcmljZUNsYXNzLlBSSUNFX0NMQVNTXzEwMCxcbiAgICAgIGh0dHBWZXJzaW9uOiBwcm9wcy5jbG91ZGZyb250Q29uZmlnPy5odHRwVmVyc2lvbiA/PyBjbG91ZGZyb250Lkh0dHBWZXJzaW9uLkhUVFAyX0FORF8zLFxuICAgICAgYWRkaXRpb25hbEJlaGF2aW9yczogcHJvcHMuY2xvdWRmcm9udENvbmZpZz8uYWRkaXRpb25hbEJlaGF2aW9ycyA/PyB7fSxcbiAgICAgIGVycm9yUmVzcG9uc2VzOiBwcm9wcy5jbG91ZGZyb250Q29uZmlnPy5lcnJvclJlc3BvbnNlcyA/PyB0aGlzLmdldERlZmF1bHRFcnJvclJlc3BvbnNlcygpXG4gICAgfTtcblxuICAgIGNvbnN0IG1vbml0b3JpbmdDb25maWcgPSB7XG4gICAgICBlbmFibGVCYXNpY0xvZ3M6IHByb3BzLm1vbml0b3JpbmdDb25maWc/LmVuYWJsZUJhc2ljTG9ncyA/PyBmYWxzZVxuICAgIH07XG5cbiAgICAvLyBTMyBCdWNrZXQgZm9yIHN0YXRpYyB3ZWJzaXRlIGhvc3RpbmcgLSBzaW1wbGlmaWVkIGNvbmZpZ3VyYXRpb25cbiAgICBjb25zdCBidWNrZXRQcm9wczogczMuQnVja2V0UHJvcHMgPSB7XG4gICAgICBidWNrZXROYW1lOiBwcm9wcy5idWNrZXROYW1lLFxuICAgICAgd2Vic2l0ZUluZGV4RG9jdW1lbnQ6ICdpbmRleC5odG1sJyxcbiAgICAgIHdlYnNpdGVFcnJvckRvY3VtZW50OiAnaW5kZXguaHRtbCcsIC8vIFNQQSByb3V0aW5nIHN1cHBvcnRcbiAgICAgIHB1YmxpY1JlYWRBY2Nlc3M6IGZhbHNlLCAvLyBTZWN1cml0eTogVXNlIENsb3VkRnJvbnQgT0FJIGluc3RlYWRcbiAgICAgIGJsb2NrUHVibGljQWNjZXNzOiBzMy5CbG9ja1B1YmxpY0FjY2Vzcy5CTE9DS19BTEwsXG4gICAgICBlbmNyeXB0aW9uOiBzMy5CdWNrZXRFbmNyeXB0aW9uLlMzX01BTkFHRUQsXG4gICAgICByZW1vdmFsUG9saWN5OiBwcm9wcy5lbnZpcm9ubWVudCA9PT0gJ3Byb2QnIFxuICAgICAgICA/IGNkay5SZW1vdmFsUG9saWN5LlJFVEFJTiBcbiAgICAgICAgOiBjZGsuUmVtb3ZhbFBvbGljeS5ERVNUUk9ZLFxuICAgICAgYXV0b0RlbGV0ZU9iamVjdHM6IHByb3BzLmVudmlyb25tZW50ICE9PSAncHJvZCcsXG4gICAgICB2ZXJzaW9uZWQ6IGJ1Y2tldENvbmZpZy52ZXJzaW9uZWQsXG4gICAgICAvLyBTaW1wbGlmaWVkIENPUlMgY29uZmlndXJhdGlvblxuICAgICAgY29yczogW3tcbiAgICAgICAgYWxsb3dlZE1ldGhvZHM6IFtcbiAgICAgICAgICBzMy5IdHRwTWV0aG9kcy5HRVQsXG4gICAgICAgICAgczMuSHR0cE1ldGhvZHMuSEVBRCxcbiAgICAgICAgICBzMy5IdHRwTWV0aG9kcy5QVVQsXG4gICAgICAgICAgczMuSHR0cE1ldGhvZHMuUE9TVFxuICAgICAgICBdLFxuICAgICAgICBhbGxvd2VkT3JpZ2luczogWycqJ10sIC8vIFNpbXBsaWZpZWQgZm9yIGRldmVsb3BtZW50XG4gICAgICAgIGFsbG93ZWRIZWFkZXJzOiBbJyonXSxcbiAgICAgICAgbWF4QWdlOiAzMDAwXG4gICAgICB9XVxuICAgIH07XG5cbiAgICB0aGlzLmJ1Y2tldCA9IG5ldyBzMy5CdWNrZXQodGhpcywgJ1dlYnNpdGVCdWNrZXQnLCBidWNrZXRQcm9wcyk7XG5cbiAgICB0aGlzLmJ1Y2tldE5hbWUgPSBwcm9wcy5idWNrZXROYW1lO1xuXG4gICAgLy8gT3JpZ2luIEFjY2VzcyBJZGVudGl0eSBmb3Igc2VjdXJlIENsb3VkRnJvbnQgYWNjZXNzXG4gICAgdGhpcy5vcmlnaW5BY2Nlc3NJZGVudGl0eSA9IG5ldyBjbG91ZGZyb250Lk9yaWdpbkFjY2Vzc0lkZW50aXR5KHRoaXMsICdPQUknLCB7XG4gICAgICBjb21tZW50OiBgT0FJIGZvciBTcnVqYW5hT25saW5lIEZyb250ZW5kIC0gJHtwcm9wcy5lbnZpcm9ubWVudH1gXG4gICAgfSk7XG5cbiAgICAvLyBTaW1wbGUgYnVja2V0IHBvbGljeSAtIG9ubHkgYWxsb3cgQ2xvdWRGcm9udCBPQUkgYWNjZXNzXG4gICAgdGhpcy5idWNrZXQuYWRkVG9SZXNvdXJjZVBvbGljeShuZXcgaWFtLlBvbGljeVN0YXRlbWVudCh7XG4gICAgICBzaWQ6ICdBbGxvd0Nsb3VkRnJvbnRBY2Nlc3MnLFxuICAgICAgZWZmZWN0OiBpYW0uRWZmZWN0LkFMTE9XLFxuICAgICAgYWN0aW9uczogWydzMzpHZXRPYmplY3QnXSxcbiAgICAgIHJlc291cmNlczogW3RoaXMuYnVja2V0LmFybkZvck9iamVjdHMoJyonKV0sXG4gICAgICBwcmluY2lwYWxzOiBbdGhpcy5vcmlnaW5BY2Nlc3NJZGVudGl0eS5ncmFudFByaW5jaXBhbF1cbiAgICB9KSk7XG5cbiAgICAvLyBVc2UgYnVpbHQtaW4gcG9saWNpZXMgZm9yIHNpbXBsaWNpdHlcbiAgICB0aGlzLmNhY2hlUG9saWN5ID0gY2xvdWRmcm9udC5DYWNoZVBvbGljeS5DQUNISU5HX09QVElNSVpFRDtcbiAgICB0aGlzLnJlc3BvbnNlSGVhZGVyc1BvbGljeSA9IGNsb3VkZnJvbnQuUmVzcG9uc2VIZWFkZXJzUG9saWN5LlNFQ1VSSVRZX0hFQURFUlM7XG5cbiAgICAvLyBTaW1wbGlmaWVkIGFkZGl0aW9uYWwgYmVoYXZpb3JzIC0gb25seSBlc3NlbnRpYWwgb25lc1xuICAgIGNvbnN0IGFkZGl0aW9uYWxCZWhhdmlvcnM6IFJlY29yZDxzdHJpbmcsIGNsb3VkZnJvbnQuQmVoYXZpb3JPcHRpb25zPiA9IHtcbiAgICAgIC8vIEFkZCBjdXN0b20gYmVoYXZpb3JzIGZyb20gY29uZmlndXJhdGlvblxuICAgICAgLi4uY2xvdWRmcm9udENvbmZpZy5hZGRpdGlvbmFsQmVoYXZpb3JzXG4gICAgfTtcblxuICAgIC8vIFNpbXBsaWZpZWQgQ2xvdWRGcm9udCBEaXN0cmlidXRpb25cbiAgICB0aGlzLmRpc3RyaWJ1dGlvbiA9IG5ldyBjbG91ZGZyb250LkRpc3RyaWJ1dGlvbih0aGlzLCAnRGlzdHJpYnV0aW9uJywge1xuICAgICAgZGVmYXVsdEJlaGF2aW9yOiB7XG4gICAgICAgIG9yaWdpbjogb3JpZ2lucy5TM0J1Y2tldE9yaWdpbi53aXRoT3JpZ2luQWNjZXNzSWRlbnRpdHkodGhpcy5idWNrZXQsIHtcbiAgICAgICAgICBvcmlnaW5BY2Nlc3NJZGVudGl0eTogdGhpcy5vcmlnaW5BY2Nlc3NJZGVudGl0eVxuICAgICAgICB9KSxcbiAgICAgICAgdmlld2VyUHJvdG9jb2xQb2xpY3k6IGNsb3VkZnJvbnQuVmlld2VyUHJvdG9jb2xQb2xpY3kuUkVESVJFQ1RfVE9fSFRUUFMsXG4gICAgICAgIGFsbG93ZWRNZXRob2RzOiBjbG91ZGZyb250LkFsbG93ZWRNZXRob2RzLkFMTE9XX0dFVF9IRUFEX09QVElPTlMsXG4gICAgICAgIGNhY2hlZE1ldGhvZHM6IGNsb3VkZnJvbnQuQ2FjaGVkTWV0aG9kcy5DQUNIRV9HRVRfSEVBRF9PUFRJT05TLFxuICAgICAgICBjb21wcmVzczogdHJ1ZSxcbiAgICAgICAgY2FjaGVQb2xpY3k6IGNsb3VkZnJvbnQuQ2FjaGVQb2xpY3kuQ0FDSElOR19PUFRJTUlaRUQsXG4gICAgICAgIHJlc3BvbnNlSGVhZGVyc1BvbGljeTogY2xvdWRmcm9udC5SZXNwb25zZUhlYWRlcnNQb2xpY3kuU0VDVVJJVFlfSEVBREVSU1xuICAgICAgfSxcbiAgICAgIGFkZGl0aW9uYWxCZWhhdmlvcnM6IGFkZGl0aW9uYWxCZWhhdmlvcnMsXG4gICAgICBkZWZhdWx0Um9vdE9iamVjdDogJ2luZGV4Lmh0bWwnLFxuICAgICAgZXJyb3JSZXNwb25zZXM6IGNsb3VkZnJvbnRDb25maWcuZXJyb3JSZXNwb25zZXMsXG4gICAgICBwcmljZUNsYXNzOiBjbG91ZGZyb250Q29uZmlnLnByaWNlQ2xhc3MsXG4gICAgICBlbmFibGVkOiB0cnVlLFxuICAgICAgaHR0cFZlcnNpb246IGNsb3VkZnJvbnRDb25maWcuaHR0cFZlcnNpb24sXG4gICAgICBjb21tZW50OiBgU3J1amFuYU9ubGluZSBGcm9udGVuZCBEaXN0cmlidXRpb24gLSAke3Byb3BzLmVudmlyb25tZW50fWAsXG4gICAgICAvLyBDdXN0b20gZG9tYWluIGNvbmZpZ3VyYXRpb25cbiAgICAgIGRvbWFpbk5hbWVzOiBwcm9wcy5kb21haW5OYW1lID8gW3Byb3BzLmRvbWFpbk5hbWVdIDogdW5kZWZpbmVkLFxuICAgICAgY2VydGlmaWNhdGU6IHByb3BzLmNlcnRpZmljYXRlQXJuID8gXG4gICAgICAgIGFjbS5DZXJ0aWZpY2F0ZS5mcm9tQ2VydGlmaWNhdGVBcm4odGhpcywgJ0NlcnRpZmljYXRlJywgcHJvcHMuY2VydGlmaWNhdGVBcm4pIDogXG4gICAgICAgIHVuZGVmaW5lZCxcbiAgICAgIC8vIFNpbXBsaWZpZWQgZGlzdHJpYnV0aW9uIHNldHRpbmdzXG4gICAgICBlbmFibGVJcHY2OiB0cnVlLFxuICAgICAgZW5hYmxlTG9nZ2luZzogZmFsc2UsXG4gICAgICBtaW5pbXVtUHJvdG9jb2xWZXJzaW9uOiBjbG91ZGZyb250LlNlY3VyaXR5UG9saWN5UHJvdG9jb2wuVExTX1YxXzJfMjAyMVxuICAgIH0pO1xuXG4gICAgdGhpcy5kaXN0cmlidXRpb25JZCA9IHRoaXMuZGlzdHJpYnV0aW9uLmRpc3RyaWJ1dGlvbklkO1xuICAgIFxuICAgIC8vIFNldCB3ZWJzaXRlIFVSTCBiYXNlZCBvbiBjdXN0b20gZG9tYWluIG9yIENsb3VkRnJvbnQgZG9tYWluXG4gICAgdGhpcy53ZWJzaXRlVXJsID0gcHJvcHMuZG9tYWluTmFtZSA/IFxuICAgICAgYGh0dHBzOi8vJHtwcm9wcy5kb21haW5OYW1lfWAgOiBcbiAgICAgIGBodHRwczovLyR7dGhpcy5kaXN0cmlidXRpb24uZGlzdHJpYnV0aW9uRG9tYWluTmFtZX1gO1xuXG4gICAgLy8gQ3JlYXRlIFJvdXRlNTMgcmVjb3JkIGZvciBjdXN0b20gZG9tYWluIGlmIHByb3ZpZGVkXG4gICAgaWYgKHByb3BzLmRvbWFpbk5hbWUgJiYgcHJvcHMuY2VydGlmaWNhdGVBcm4pIHtcbiAgICAgIHRoaXMuY3JlYXRlUm91dGU1M1JlY29yZChwcm9wcy5kb21haW5OYW1lKTtcbiAgICB9XG5cbiAgICAvLyBDcmVhdGUgY2FjaGUgaW52YWxpZGF0aW9uIGN1c3RvbSByZXNvdXJjZVxuICAgIHRoaXMuY3JlYXRlSW52YWxpZGF0aW9uUmVzb3VyY2UoKTtcblxuICAgIC8vIFNpbXBsaWZpZWQgbW9uaXRvcmluZyAtIG9ubHkgYmFzaWMgbG9ncyBpZiBlbmFibGVkXG4gICAgaWYgKG1vbml0b3JpbmdDb25maWcuZW5hYmxlQmFzaWNMb2dzKSB7XG4gICAgICAvLyBCYXNpYyBDbG91ZFdhdGNoIGxvZ3Mgb25seSAtIG5vIGFsYXJtcyBvciBkYXNoYm9hcmRzXG4gICAgICBjZGsuVGFncy5vZih0aGlzKS5hZGQoJ01vbml0b3JpbmcnLCAnQmFzaWNMb2dzJyk7XG4gICAgfVxuXG4gICAgLy8gQWRkIHRhZ3MgZm9yIHJlc291cmNlIG1hbmFnZW1lbnRcbiAgICBjZGsuVGFncy5vZih0aGlzKS5hZGQoJ0NvbXBvbmVudCcsICdTdGF0aWNXZWJzaXRlJyk7XG4gICAgY2RrLlRhZ3Mub2YodGhpcykuYWRkKCdFbnZpcm9ubWVudCcsIHByb3BzLmVudmlyb25tZW50KTtcbiAgfVxuXG5cblxuXG5cbiAgcHJpdmF0ZSBjcmVhdGVSb3V0ZTUzUmVjb3JkKGRvbWFpbk5hbWU6IHN0cmluZyk6IHZvaWQge1xuICAgIC8vIEV4dHJhY3QgaG9zdGVkIHpvbmUgZnJvbSBkb21haW4gbmFtZVxuICAgIGNvbnN0IGRvbWFpblBhcnRzID0gZG9tYWluTmFtZS5zcGxpdCgnLicpO1xuICAgIGNvbnN0IGhvc3RlZFpvbmVOYW1lID0gZG9tYWluUGFydHMuc2xpY2UoLTIpLmpvaW4oJy4nKTtcbiAgICBcbiAgICAvLyBMb29rIHVwIGV4aXN0aW5nIGhvc3RlZCB6b25lXG4gICAgY29uc3QgaG9zdGVkWm9uZSA9IHJvdXRlNTMuSG9zdGVkWm9uZS5mcm9tTG9va3VwKHRoaXMsICdIb3N0ZWRab25lJywge1xuICAgICAgZG9tYWluTmFtZTogaG9zdGVkWm9uZU5hbWVcbiAgICB9KTtcblxuICAgIC8vIENyZWF0ZSBBIHJlY29yZCBwb2ludGluZyB0byBDbG91ZEZyb250IGRpc3RyaWJ1dGlvblxuICAgIG5ldyByb3V0ZTUzLkFSZWNvcmQodGhpcywgJ0FsaWFzUmVjb3JkJywge1xuICAgICAgem9uZTogaG9zdGVkWm9uZSxcbiAgICAgIHJlY29yZE5hbWU6IGRvbWFpbk5hbWUsXG4gICAgICB0YXJnZXQ6IHJvdXRlNTMuUmVjb3JkVGFyZ2V0LmZyb21BbGlhcyhcbiAgICAgICAgbmV3IHRhcmdldHMuQ2xvdWRGcm9udFRhcmdldCh0aGlzLmRpc3RyaWJ1dGlvbilcbiAgICAgICksXG4gICAgICBjb21tZW50OiBgU3J1amFuYU9ubGluZSBmcm9udGVuZCBkb21haW4gLSAke2RvbWFpbk5hbWV9YFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBjcmVhdGVJbnZhbGlkYXRpb25SZXNvdXJjZSgpOiB2b2lkIHtcbiAgICAvLyBDdXN0b20gcmVzb3VyY2UgZm9yIGNhY2hlIGludmFsaWRhdGlvbiBkdXJpbmcgZGVwbG95bWVudFxuICAgIGNvbnN0IGludmFsaWRhdGlvblJlc291cmNlID0gbmV3IGNyLkF3c0N1c3RvbVJlc291cmNlKHRoaXMsICdJbnZhbGlkYXRpb25SZXNvdXJjZScsIHtcbiAgICAgIG9uQ3JlYXRlOiB7XG4gICAgICAgIHNlcnZpY2U6ICdDbG91ZEZyb250JyxcbiAgICAgICAgYWN0aW9uOiAnY3JlYXRlSW52YWxpZGF0aW9uJyxcbiAgICAgICAgcGFyYW1ldGVyczoge1xuICAgICAgICAgIERpc3RyaWJ1dGlvbklkOiB0aGlzLmRpc3RyaWJ1dGlvbklkLFxuICAgICAgICAgIEludmFsaWRhdGlvbkJhdGNoOiB7XG4gICAgICAgICAgICBQYXRoczoge1xuICAgICAgICAgICAgICBRdWFudGl0eTogMSxcbiAgICAgICAgICAgICAgSXRlbXM6IFsnLyonXVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIENhbGxlclJlZmVyZW5jZTogYGluaXRpYWwtaW52YWxpZGF0aW9uLSR7RGF0ZS5ub3coKX1gXG4gICAgICAgICAgfVxuICAgICAgICB9LFxuICAgICAgICBwaHlzaWNhbFJlc291cmNlSWQ6IGNyLlBoeXNpY2FsUmVzb3VyY2VJZC5vZihgaW52YWxpZGF0aW9uLSR7dGhpcy5kaXN0cmlidXRpb25JZH1gKVxuICAgICAgfSxcbiAgICAgIHBvbGljeTogY3IuQXdzQ3VzdG9tUmVzb3VyY2VQb2xpY3kuZnJvbVNka0NhbGxzKHtcbiAgICAgICAgcmVzb3VyY2VzOiBbXG4gICAgICAgICAgYGFybjphd3M6Y2xvdWRmcm9udDo6JHtjZGsuU3RhY2sub2YodGhpcykuYWNjb3VudH06ZGlzdHJpYnV0aW9uLyR7dGhpcy5kaXN0cmlidXRpb25JZH1gXG4gICAgICAgIF1cbiAgICAgIH0pXG4gICAgfSk7XG5cbiAgICAvLyBFbnN1cmUgaW52YWxpZGF0aW9uIGhhcHBlbnMgYWZ0ZXIgZGlzdHJpYnV0aW9uIGlzIGNyZWF0ZWRcbiAgICBpbnZhbGlkYXRpb25SZXNvdXJjZS5ub2RlLmFkZERlcGVuZGVuY3kodGhpcy5kaXN0cmlidXRpb24pO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZSBhIGNhY2hlIGludmFsaWRhdGlvbiBmb3IgZGVwbG95bWVudFxuICAgKiBUaGlzIG1ldGhvZCBjYW4gYmUgY2FsbGVkIGZyb20gZGVwbG95bWVudCBzY3JpcHRzXG4gICAqL1xuICBwdWJsaWMgY3JlYXRlSW52YWxpZGF0aW9uKHBhdGhzOiBzdHJpbmdbXSA9IFsnLyonXSk6IGNyLkF3c0N1c3RvbVJlc291cmNlIHtcbiAgICByZXR1cm4gbmV3IGNyLkF3c0N1c3RvbVJlc291cmNlKHRoaXMsIGBJbnZhbGlkYXRpb24tJHtEYXRlLm5vdygpfWAsIHtcbiAgICAgIG9uQ3JlYXRlOiB7XG4gICAgICAgIHNlcnZpY2U6ICdDbG91ZEZyb250JyxcbiAgICAgICAgYWN0aW9uOiAnY3JlYXRlSW52YWxpZGF0aW9uJyxcbiAgICAgICAgcGFyYW1ldGVyczoge1xuICAgICAgICAgIERpc3RyaWJ1dGlvbklkOiB0aGlzLmRpc3RyaWJ1dGlvbklkLFxuICAgICAgICAgIEludmFsaWRhdGlvbkJhdGNoOiB7XG4gICAgICAgICAgICBQYXRoczoge1xuICAgICAgICAgICAgICBRdWFudGl0eTogcGF0aHMubGVuZ3RoLFxuICAgICAgICAgICAgICBJdGVtczogcGF0aHNcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBDYWxsZXJSZWZlcmVuY2U6IGBkZXBsb3ltZW50LWludmFsaWRhdGlvbi0ke0RhdGUubm93KCl9YFxuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgcGh5c2ljYWxSZXNvdXJjZUlkOiBjci5QaHlzaWNhbFJlc291cmNlSWQub2YoYGludmFsaWRhdGlvbi0ke0RhdGUubm93KCl9YClcbiAgICAgIH0sXG4gICAgICBwb2xpY3k6IGNyLkF3c0N1c3RvbVJlc291cmNlUG9saWN5LmZyb21TZGtDYWxscyh7XG4gICAgICAgIHJlc291cmNlczogW1xuICAgICAgICAgIGBhcm46YXdzOmNsb3VkZnJvbnQ6OiR7Y2RrLlN0YWNrLm9mKHRoaXMpLmFjY291bnR9OmRpc3RyaWJ1dGlvbi8ke3RoaXMuZGlzdHJpYnV0aW9uSWR9YFxuICAgICAgICBdXG4gICAgICB9KVxuICAgIH0pO1xuICB9XG5cbiAgLyoqXG4gICAqIEdyYW50IHBlcm1pc3Npb25zIHRvIGEgcHJpbmNpcGFsIHRvIGludmFsaWRhdGUgdGhlIENsb3VkRnJvbnQgZGlzdHJpYnV0aW9uXG4gICAqL1xuICBwdWJsaWMgZ3JhbnRJbnZhbGlkYXRlKGdyYW50ZWU6IGlhbS5JR3JhbnRhYmxlKTogaWFtLkdyYW50IHtcbiAgICByZXR1cm4gaWFtLkdyYW50LmFkZFRvUHJpbmNpcGFsKHtcbiAgICAgIGdyYW50ZWUsXG4gICAgICBhY3Rpb25zOiBbXG4gICAgICAgICdjbG91ZGZyb250OkNyZWF0ZUludmFsaWRhdGlvbicsXG4gICAgICAgICdjbG91ZGZyb250OkdldEludmFsaWRhdGlvbicsXG4gICAgICAgICdjbG91ZGZyb250Okxpc3RJbnZhbGlkYXRpb25zJ1xuICAgICAgXSxcbiAgICAgIHJlc291cmNlQXJuczogW1xuICAgICAgICBgYXJuOmF3czpjbG91ZGZyb250Ojoke2Nkay5TdGFjay5vZih0aGlzKS5hY2NvdW50fTpkaXN0cmlidXRpb24vJHt0aGlzLmRpc3RyaWJ1dGlvbklkfWBcbiAgICAgIF1cbiAgICB9KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBWYWxpZGF0ZXMgdGhlIGNvbnN0cnVjdCBwcm9wZXJ0aWVzXG4gICAqIEBwYXJhbSBwcm9wcyAtIFByb3BlcnRpZXMgdG8gdmFsaWRhdGVcbiAgICogQHRocm93cyBFcnJvciBpZiB2YWxpZGF0aW9uIGZhaWxzXG4gICAqL1xuICBwcml2YXRlIHZhbGlkYXRlUHJvcHMocHJvcHM6IFN0YXRpY1dlYnNpdGVQcm9wcyk6IHZvaWQge1xuICAgIC8vIFZhbGlkYXRlIGJ1Y2tldCBuYW1lXG4gICAgaWYgKCFwcm9wcy5idWNrZXROYW1lIHx8IHByb3BzLmJ1Y2tldE5hbWUubGVuZ3RoIDwgMyB8fCBwcm9wcy5idWNrZXROYW1lLmxlbmd0aCA+IDYzKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0J1Y2tldCBuYW1lIG11c3QgYmUgYmV0d2VlbiAzIGFuZCA2MyBjaGFyYWN0ZXJzIGxvbmcnKTtcbiAgICB9XG5cbiAgICBpZiAoIS9eW2EtejAtOS4tXSskLy50ZXN0KHByb3BzLmJ1Y2tldE5hbWUpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0J1Y2tldCBuYW1lIGNhbiBvbmx5IGNvbnRhaW4gbG93ZXJjYXNlIGxldHRlcnMsIG51bWJlcnMsIGRvdHMsIGFuZCBoeXBoZW5zJyk7XG4gICAgfVxuXG4gICAgaWYgKHByb3BzLmJ1Y2tldE5hbWUuc3RhcnRzV2l0aCgnLicpIHx8IHByb3BzLmJ1Y2tldE5hbWUuZW5kc1dpdGgoJy4nKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdCdWNrZXQgbmFtZSBjYW5ub3Qgc3RhcnQgb3IgZW5kIHdpdGggYSBkb3QnKTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBlbnZpcm9ubWVudFxuICAgIGNvbnN0IHZhbGlkRW52aXJvbm1lbnRzOiBzdHJpbmdbXSA9IFsnZGV2JywgJ3N0YWdpbmcnLCAncHJvZCddO1xuICAgIGlmICghdmFsaWRFbnZpcm9ubWVudHMuaW5jbHVkZXMocHJvcHMuZW52aXJvbm1lbnQgYXMgc3RyaW5nKSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBJbnZhbGlkIGVudmlyb25tZW50OiAke3Byb3BzLmVudmlyb25tZW50fS4gTXVzdCBiZSBvbmUgb2Y6ICR7dmFsaWRFbnZpcm9ubWVudHMuam9pbignLCAnKX1gKTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBkb21haW4gYW5kIGNlcnRpZmljYXRlIGNvbmZpZ3VyYXRpb25cbiAgICBpZiAocHJvcHMuZG9tYWluTmFtZSAmJiAhcHJvcHMuY2VydGlmaWNhdGVBcm4pIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignQ2VydGlmaWNhdGUgQVJOIGlzIHJlcXVpcmVkIHdoZW4gdXNpbmcgYSBjdXN0b20gZG9tYWluJyk7XG4gICAgfVxuXG4gICAgaWYgKHByb3BzLmNlcnRpZmljYXRlQXJuICYmICFwcm9wcy5kb21haW5OYW1lKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0RvbWFpbiBuYW1lIGlzIHJlcXVpcmVkIHdoZW4gcHJvdmlkaW5nIGEgY2VydGlmaWNhdGUgQVJOJyk7XG4gICAgfVxuXG4gICAgLy8gVmFsaWRhdGUgY2VydGlmaWNhdGUgQVJOIGZvcm1hdFxuICAgIGlmIChwcm9wcy5jZXJ0aWZpY2F0ZUFybiAmJiAhcHJvcHMuY2VydGlmaWNhdGVBcm4uc3RhcnRzV2l0aCgnYXJuOmF3czphY206dXMtZWFzdC0xOicpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoJ0NlcnRpZmljYXRlIEFSTiBtdXN0IGJlIGluIHVzLWVhc3QtMSByZWdpb24gZm9yIENsb3VkRnJvbnQnKTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBkb21haW4gbmFtZSBmb3JtYXRcbiAgICBpZiAocHJvcHMuZG9tYWluTmFtZSAmJiAhL15bYS16QS1aMC05Li1dK1xcLlthLXpBLVpdezIsfSQvLnRlc3QocHJvcHMuZG9tYWluTmFtZSkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignSW52YWxpZCBkb21haW4gbmFtZSBmb3JtYXQnKTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBBUEkgVVJMIGZvcm1hdCAoc2tpcCB2YWxpZGF0aW9uIGZvciBDREsgdG9rZW5zKVxuICAgIGlmIChwcm9wcy5hcGlVcmwgJiYgIWNkay5Ub2tlbi5pc1VucmVzb2x2ZWQocHJvcHMuYXBpVXJsKSkge1xuICAgICAgdHJ5IHtcbiAgICAgICAgbmV3IFVSTChwcm9wcy5hcGlVcmwpO1xuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcignSW52YWxpZCBBUEkgVVJMIGZvcm1hdCcpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGRlZmF1bHQgbGlmZWN5Y2xlIHJ1bGVzIGJhc2VkIG9uIGVudmlyb25tZW50XG4gICAqIEBwYXJhbSBlbnZpcm9ubWVudCAtIFRoZSBkZXBsb3ltZW50IGVudmlyb25tZW50XG4gICAqIEByZXR1cm5zIEFycmF5IG9mIGxpZmVjeWNsZSBydWxlc1xuICAgKi9cbiAgcHJpdmF0ZSBnZXREZWZhdWx0TGlmZWN5Y2xlUnVsZXMoZW52aXJvbm1lbnQ6IHN0cmluZyk6IHMzLkxpZmVjeWNsZVJ1bGVbXSB7XG4gICAgY29uc3QgcnVsZXM6IHMzLkxpZmVjeWNsZVJ1bGVbXSA9IFtcbiAgICAgIHtcbiAgICAgICAgaWQ6ICdEZWxldGVJbmNvbXBsZXRlTXVsdGlwYXJ0VXBsb2FkcycsXG4gICAgICAgIGFib3J0SW5jb21wbGV0ZU11bHRpcGFydFVwbG9hZEFmdGVyOiBjZGsuRHVyYXRpb24uZGF5cyg3KSxcbiAgICAgICAgZW5hYmxlZDogdHJ1ZVxuICAgICAgfVxuICAgIF07XG5cbiAgICBpZiAoZW52aXJvbm1lbnQgPT09ICdwcm9kJykge1xuICAgICAgcnVsZXMucHVzaCh7XG4gICAgICAgIGlkOiAnRGVsZXRlT2xkVmVyc2lvbnMnLFxuICAgICAgICBub25jdXJyZW50VmVyc2lvbkV4cGlyYXRpb246IGNkay5EdXJhdGlvbi5kYXlzKDMwKSxcbiAgICAgICAgZW5hYmxlZDogdHJ1ZVxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHJ1bGVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgZGVmYXVsdCBlcnJvciByZXNwb25zZXMgZm9yIFNQQSByb3V0aW5nXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIGVycm9yIHJlc3BvbnNlc1xuICAgKi9cbiAgcHJpdmF0ZSBnZXREZWZhdWx0RXJyb3JSZXNwb25zZXMoKTogY2xvdWRmcm9udC5FcnJvclJlc3BvbnNlW10ge1xuICAgIHJldHVybiBbXG4gICAgICB7XG4gICAgICAgIGh0dHBTdGF0dXM6IDQwNCxcbiAgICAgICAgcmVzcG9uc2VIdHRwU3RhdHVzOiAyMDAsXG4gICAgICAgIHJlc3BvbnNlUGFnZVBhdGg6ICcvaW5kZXguaHRtbCcsXG4gICAgICAgIHR0bDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoMSkgLy8gVmVyeSBzaG9ydCBUVEwgZm9yIFNQQSByb3V0aW5nXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBodHRwU3RhdHVzOiA0MDMsXG4gICAgICAgIHJlc3BvbnNlSHR0cFN0YXR1czogMjAwLFxuICAgICAgICByZXNwb25zZVBhZ2VQYXRoOiAnL2luZGV4Lmh0bWwnLFxuICAgICAgICB0dGw6IGNkay5EdXJhdGlvbi5taW51dGVzKDEpIC8vIFZlcnkgc2hvcnQgVFRMIGZvciBTUEEgcm91dGluZ1xuICAgICAgfVxuICAgIF07XG4gIH1cblxuXG5cbiAgLyoqXG4gICAqIEFkZHMgYSBjdXN0b20gYmVoYXZpb3IgdG8gdGhlIENsb3VkRnJvbnQgZGlzdHJpYnV0aW9uXG4gICAqIEBwYXJhbSBwYXRoUGF0dGVybiAtIFRoZSBwYXRoIHBhdHRlcm4gZm9yIHRoZSBiZWhhdmlvclxuICAgKiBAcGFyYW0gYmVoYXZpb3JPcHRpb25zIC0gVGhlIGJlaGF2aW9yIGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIHB1YmxpYyBhZGRCZWhhdmlvcihwYXRoUGF0dGVybjogc3RyaW5nLCBiZWhhdmlvck9wdGlvbnM6IGNsb3VkZnJvbnQuQmVoYXZpb3JPcHRpb25zKTogdm9pZCB7XG4gICAgLy8gTm90ZTogVGhpcyB3b3VsZCByZXF1aXJlIHJlY3JlYXRpbmcgdGhlIGRpc3RyaWJ1dGlvbiBpbiBDREtcbiAgICAvLyBUaGlzIGlzIGEgcGxhY2Vob2xkZXIgZm9yIHRoZSBpbnRlcmZhY2UgLSBhY3R1YWwgaW1wbGVtZW50YXRpb24gd291bGQgbmVlZFxuICAgIC8vIHRvIGJlIGRvbmUgZHVyaW5nIGNvbnN0cnVjdCBjcmVhdGlvblxuICAgIHRocm93IG5ldyBFcnJvcignQWRkaW5nIGJlaGF2aW9ycyBhZnRlciBkaXN0cmlidXRpb24gY3JlYXRpb24gaXMgbm90IHN1cHBvcnRlZC4gQ29uZmlndXJlIGJlaGF2aW9ycyBkdXJpbmcgY29uc3RydWN0IGNyZWF0aW9uLicpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIENsb3VkRnJvbnQgZGlzdHJpYnV0aW9uIGRvbWFpbiBuYW1lXG4gICAqIEByZXR1cm5zIFRoZSBDbG91ZEZyb250IGRvbWFpbiBuYW1lXG4gICAqL1xuICBwdWJsaWMgZ2V0RGlzdHJpYnV0aW9uRG9tYWluTmFtZSgpOiBzdHJpbmcge1xuICAgIHJldHVybiB0aGlzLmRpc3RyaWJ1dGlvbi5kaXN0cmlidXRpb25Eb21haW5OYW1lO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGVmZmVjdGl2ZSB3ZWJzaXRlIFVSTCAoY3VzdG9tIGRvbWFpbiBvciBDbG91ZEZyb250IGRvbWFpbilcbiAgICogQHJldHVybnMgVGhlIHdlYnNpdGUgVVJMXG4gICAqL1xuICBwdWJsaWMgZ2V0V2Vic2l0ZVVybCgpOiBzdHJpbmcge1xuICAgIHJldHVybiB0aGlzLndlYnNpdGVVcmw7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGRlcGxveW1lbnQgdXNlciB3aXRoIHBlcm1pc3Npb25zIHRvIHVwbG9hZCBmaWxlcyBhbmQgaW52YWxpZGF0ZSBjYWNoZVxuICAgKiBAcGFyYW0gdXNlck5hbWUgLSBOYW1lIGZvciB0aGUgZGVwbG95bWVudCB1c2VyXG4gICAqIEByZXR1cm5zIFRoZSBjcmVhdGVkIElBTSB1c2VyXG4gICAqL1xuICBwdWJsaWMgY3JlYXRlRGVwbG95bWVudFVzZXIodXNlck5hbWU6IHN0cmluZyk6IGlhbS5Vc2VyIHtcbiAgICBjb25zdCBkZXBsb3ltZW50VXNlciA9IG5ldyBpYW0uVXNlcih0aGlzLCAnRGVwbG95bWVudFVzZXInLCB7XG4gICAgICB1c2VyTmFtZTogdXNlck5hbWUsXG4gICAgICBwYXRoOiAnL2RlcGxveW1lbnQvJ1xuICAgIH0pO1xuXG4gICAgLy8gR3JhbnQgUzMgdXBsb2FkIHBlcm1pc3Npb25zXG4gICAgdGhpcy5idWNrZXQuZ3JhbnRSZWFkV3JpdGUoZGVwbG95bWVudFVzZXIpO1xuXG4gICAgLy8gR3JhbnQgQ2xvdWRGcm9udCBpbnZhbGlkYXRpb24gcGVybWlzc2lvbnNcbiAgICB0aGlzLmdyYW50SW52YWxpZGF0ZShkZXBsb3ltZW50VXNlcik7XG5cbiAgICByZXR1cm4gZGVwbG95bWVudFVzZXI7XG4gIH1cblxuXG59Il19