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
exports.FrontendStack = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const cloudfront = __importStar(require("aws-cdk-lib/aws-cloudfront"));
const static_website_1 = require("./constructs/static-website");
class FrontendStack extends cdk.Stack {
    websiteUrl;
    distributionId;
    bucket;
    distribution;
    constructor(scope, id, props) {
        super(scope, id, props);
        const { config, apiUrl } = props;
        // Static website construct with simplified configuration
        const staticWebsite = new static_website_1.StaticWebsite(this, 'SrujanaOnlineWebsite', {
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
exports.FrontendStack = FrontendStack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiZnJvbnRlbmQtc3RhY2suanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyJmcm9udGVuZC1zdGFjay50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUFBLGlEQUFtQztBQUNuQyx1RUFBeUQ7QUFJekQsZ0VBQTREO0FBTzVELE1BQWEsYUFBYyxTQUFRLEdBQUcsQ0FBQyxLQUFLO0lBQzFCLFVBQVUsQ0FBUztJQUNuQixjQUFjLENBQVM7SUFDdkIsTUFBTSxDQUFZO0lBQ2xCLFlBQVksQ0FBMEI7SUFFdEQsWUFBWSxLQUFnQixFQUFFLEVBQVUsRUFBRSxLQUF5QjtRQUNqRSxLQUFLLENBQUMsS0FBSyxFQUFFLEVBQUUsRUFBRSxLQUFLLENBQUMsQ0FBQztRQUV4QixNQUFNLEVBQUUsTUFBTSxFQUFFLE1BQU0sRUFBRSxHQUFHLEtBQUssQ0FBQztRQUVqQyx5REFBeUQ7UUFDekQsTUFBTSxhQUFhLEdBQUcsSUFBSSw4QkFBYSxDQUFDLElBQUksRUFBRSxzQkFBc0IsRUFBRTtZQUNwRSxVQUFVLEVBQUUsb0JBQW9CLE1BQU0sQ0FBQyxXQUFXLElBQUksSUFBSSxDQUFDLE9BQU8sRUFBRTtZQUNwRSxXQUFXLEVBQUUsTUFBTSxDQUFDLFdBQVc7WUFDL0IsVUFBVSxFQUFFLE1BQU0sQ0FBQyxVQUFVO1lBQzdCLGNBQWMsRUFBRSxNQUFNLENBQUMsY0FBYztZQUNyQyxNQUFNLEVBQUUsTUFBTTtZQUNkLGtDQUFrQztZQUNsQyxZQUFZLEVBQUU7Z0JBQ1osU0FBUyxFQUFFLEtBQUs7Z0JBQ2hCLG1CQUFtQixFQUFFLEtBQUs7YUFDM0I7WUFDRCxzQ0FBc0M7WUFDdEMsZ0JBQWdCLEVBQUU7Z0JBQ2hCLFVBQVUsRUFBRSxVQUFVLENBQUMsVUFBVSxDQUFDLGVBQWU7Z0JBQ2pELFdBQVcsRUFBRSxVQUFVLENBQUMsV0FBVyxDQUFDLEtBQUs7Z0JBQ3pDLG1CQUFtQixFQUFFLEVBQUU7Z0JBQ3ZCLCtEQUErRDtnQkFDL0QsY0FBYyxFQUFFLENBQUM7d0JBQ2YsVUFBVSxFQUFFLEdBQUc7d0JBQ2Ysa0JBQWtCLEVBQUUsR0FBRzt3QkFDdkIsZ0JBQWdCLEVBQUUsYUFBYTt3QkFDL0IsR0FBRyxFQUFFLEdBQUcsQ0FBQyxRQUFRLENBQUMsT0FBTyxDQUFDLENBQUMsQ0FBQztxQkFDN0IsRUFBRTt3QkFDRCxVQUFVLEVBQUUsR0FBRzt3QkFDZixrQkFBa0IsRUFBRSxHQUFHO3dCQUN2QixnQkFBZ0IsRUFBRSxhQUFhO3dCQUMvQixHQUFHLEVBQUUsR0FBRyxDQUFDLFFBQVEsQ0FBQyxPQUFPLENBQUMsQ0FBQyxDQUFDO3FCQUM3QixDQUFDO2FBQ0g7WUFDRCw2QkFBNkI7WUFDN0IsZ0JBQWdCLEVBQUU7Z0JBQ2hCLGVBQWUsRUFBRSxLQUFLO2FBQ3ZCO1NBQ0YsQ0FBQyxDQUFDO1FBRUgsSUFBSSxDQUFDLFVBQVUsR0FBRyxhQUFhLENBQUMsVUFBVSxDQUFDO1FBQzNDLElBQUksQ0FBQyxjQUFjLEdBQUcsYUFBYSxDQUFDLGNBQWMsQ0FBQztRQUNuRCxJQUFJLENBQUMsTUFBTSxHQUFHLGFBQWEsQ0FBQyxNQUFNLENBQUM7UUFDbkMsSUFBSSxDQUFDLFlBQVksR0FBRyxhQUFhLENBQUMsWUFBWSxDQUFDO1FBRS9DLFVBQVU7UUFDVixJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLFlBQVksRUFBRTtZQUNwQyxLQUFLLEVBQUUsSUFBSSxDQUFDLFVBQVU7WUFDdEIsV0FBVyxFQUFFLDZCQUE2QjtZQUMxQyxVQUFVLEVBQUUsR0FBRyxFQUFFLGFBQWE7U0FDL0IsQ0FBQyxDQUFDO1FBRUgsSUFBSSxHQUFHLENBQUMsU0FBUyxDQUFDLElBQUksRUFBRSxnQkFBZ0IsRUFBRTtZQUN4QyxLQUFLLEVBQUUsSUFBSSxDQUFDLGNBQWM7WUFDMUIsV0FBVyxFQUFFLG1EQUFtRDtZQUNoRSxVQUFVLEVBQUUsR0FBRyxFQUFFLGlCQUFpQjtTQUNuQyxDQUFDLENBQUM7UUFFSCxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLFFBQVEsRUFBRTtZQUNoQyxLQUFLLEVBQUUsTUFBTTtZQUNiLFdBQVcsRUFBRSw0Q0FBNEM7WUFDekQsVUFBVSxFQUFFLEdBQUcsRUFBRSxTQUFTO1NBQzNCLENBQUMsQ0FBQztRQUVILElBQUksR0FBRyxDQUFDLFNBQVMsQ0FBQyxJQUFJLEVBQUUsY0FBYyxFQUFFO1lBQ3RDLEtBQUssRUFBRSxhQUFhLENBQUMsVUFBVTtZQUMvQixXQUFXLEVBQUUsZ0NBQWdDO1lBQzdDLFVBQVUsRUFBRSxHQUFHLEVBQUUsZUFBZTtTQUNqQyxDQUFDLENBQUM7UUFFSCxJQUFJLEdBQUcsQ0FBQyxTQUFTLENBQUMsSUFBSSxFQUFFLGlCQUFpQixFQUFFO1lBQ3pDLEtBQUssRUFBRSxNQUFNLENBQUMsVUFBVSxDQUFDLENBQUMsQ0FBQyxXQUFXLE1BQU0sQ0FBQyxVQUFVLEVBQUUsQ0FBQyxDQUFDLENBQUMsZ0JBQWdCO1lBQzVFLFdBQVcsRUFBRSxtQ0FBbUM7WUFDaEQsVUFBVSxFQUFFLEdBQUcsRUFBRSxrQkFBa0I7U0FDcEMsQ0FBQyxDQUFDO0lBQ0wsQ0FBQztDQUNGO0FBbkZELHNDQW1GQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XG5pbXBvcnQgKiBhcyBjbG91ZGZyb250IGZyb20gJ2F3cy1jZGstbGliL2F3cy1jbG91ZGZyb250JztcbmltcG9ydCAqIGFzIHMzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zMyc7XG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcbmltcG9ydCB7IFN0YWNrQ29uZmlnIH0gZnJvbSAnLi9iYWNrZW5kLXN0YWNrJztcbmltcG9ydCB7IFN0YXRpY1dlYnNpdGUgfSBmcm9tICcuL2NvbnN0cnVjdHMvc3RhdGljLXdlYnNpdGUnO1xuXG5leHBvcnQgaW50ZXJmYWNlIEZyb250ZW5kU3RhY2tQcm9wcyBleHRlbmRzIGNkay5TdGFja1Byb3BzIHtcbiAgY29uZmlnOiBTdGFja0NvbmZpZztcbiAgYXBpVXJsOiBzdHJpbmc7XG59XG5cbmV4cG9ydCBjbGFzcyBGcm9udGVuZFN0YWNrIGV4dGVuZHMgY2RrLlN0YWNrIHtcbiAgcHVibGljIHJlYWRvbmx5IHdlYnNpdGVVcmw6IHN0cmluZztcbiAgcHVibGljIHJlYWRvbmx5IGRpc3RyaWJ1dGlvbklkOiBzdHJpbmc7XG4gIHB1YmxpYyByZWFkb25seSBidWNrZXQ6IHMzLkJ1Y2tldDtcbiAgcHVibGljIHJlYWRvbmx5IGRpc3RyaWJ1dGlvbjogY2xvdWRmcm9udC5EaXN0cmlidXRpb247XG5cbiAgY29uc3RydWN0b3Ioc2NvcGU6IENvbnN0cnVjdCwgaWQ6IHN0cmluZywgcHJvcHM6IEZyb250ZW5kU3RhY2tQcm9wcykge1xuICAgIHN1cGVyKHNjb3BlLCBpZCwgcHJvcHMpO1xuXG4gICAgY29uc3QgeyBjb25maWcsIGFwaVVybCB9ID0gcHJvcHM7XG5cbiAgICAvLyBTdGF0aWMgd2Vic2l0ZSBjb25zdHJ1Y3Qgd2l0aCBzaW1wbGlmaWVkIGNvbmZpZ3VyYXRpb25cbiAgICBjb25zdCBzdGF0aWNXZWJzaXRlID0gbmV3IFN0YXRpY1dlYnNpdGUodGhpcywgJ1NydWphbmFPbmxpbmVXZWJzaXRlJywge1xuICAgICAgYnVja2V0TmFtZTogYHNydWphbmEtZnJvbnRlbmQtJHtjb25maWcuZW52aXJvbm1lbnR9LSR7dGhpcy5hY2NvdW50fWAsXG4gICAgICBlbnZpcm9ubWVudDogY29uZmlnLmVudmlyb25tZW50LFxuICAgICAgZG9tYWluTmFtZTogY29uZmlnLmRvbWFpbk5hbWUsXG4gICAgICBjZXJ0aWZpY2F0ZUFybjogY29uZmlnLmNlcnRpZmljYXRlQXJuLFxuICAgICAgYXBpVXJsOiBhcGlVcmwsXG4gICAgICAvLyBTaW1wbGlmaWVkIGJ1Y2tldCBjb25maWd1cmF0aW9uXG4gICAgICBidWNrZXRDb25maWc6IHtcbiAgICAgICAgdmVyc2lvbmVkOiBmYWxzZSxcbiAgICAgICAgc2VydmVyQWNjZXNzTG9nZ2luZzogZmFsc2VcbiAgICAgIH0sXG4gICAgICAvLyBTaW1wbGlmaWVkIENsb3VkRnJvbnQgY29uZmlndXJhdGlvblxuICAgICAgY2xvdWRmcm9udENvbmZpZzoge1xuICAgICAgICBwcmljZUNsYXNzOiBjbG91ZGZyb250LlByaWNlQ2xhc3MuUFJJQ0VfQ0xBU1NfMTAwLFxuICAgICAgICBodHRwVmVyc2lvbjogY2xvdWRmcm9udC5IdHRwVmVyc2lvbi5IVFRQMixcbiAgICAgICAgYWRkaXRpb25hbEJlaGF2aW9yczoge30sXG4gICAgICAgIC8vIEVycm9yIHJlc3BvbnNlcyBmb3IgU1BBIHJvdXRpbmcgLSBlc3NlbnRpYWwgZm9yIFJlYWN0IFJvdXRlclxuICAgICAgICBlcnJvclJlc3BvbnNlczogW3tcbiAgICAgICAgICBodHRwU3RhdHVzOiA0MDQsXG4gICAgICAgICAgcmVzcG9uc2VIdHRwU3RhdHVzOiAyMDAsXG4gICAgICAgICAgcmVzcG9uc2VQYWdlUGF0aDogJy9pbmRleC5odG1sJyxcbiAgICAgICAgICB0dGw6IGNkay5EdXJhdGlvbi5taW51dGVzKDEpXG4gICAgICAgIH0sIHtcbiAgICAgICAgICBodHRwU3RhdHVzOiA0MDMsXG4gICAgICAgICAgcmVzcG9uc2VIdHRwU3RhdHVzOiAyMDAsXG4gICAgICAgICAgcmVzcG9uc2VQYWdlUGF0aDogJy9pbmRleC5odG1sJyxcbiAgICAgICAgICB0dGw6IGNkay5EdXJhdGlvbi5taW51dGVzKDEpXG4gICAgICAgIH1dXG4gICAgICB9LFxuICAgICAgLy8gRGlzYWJsZSBjb21wbGV4IG1vbml0b3JpbmdcbiAgICAgIG1vbml0b3JpbmdDb25maWc6IHtcbiAgICAgICAgZW5hYmxlQmFzaWNMb2dzOiBmYWxzZVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy53ZWJzaXRlVXJsID0gc3RhdGljV2Vic2l0ZS53ZWJzaXRlVXJsO1xuICAgIHRoaXMuZGlzdHJpYnV0aW9uSWQgPSBzdGF0aWNXZWJzaXRlLmRpc3RyaWJ1dGlvbklkO1xuICAgIHRoaXMuYnVja2V0ID0gc3RhdGljV2Vic2l0ZS5idWNrZXQ7XG4gICAgdGhpcy5kaXN0cmlidXRpb24gPSBzdGF0aWNXZWJzaXRlLmRpc3RyaWJ1dGlvbjtcblxuICAgIC8vIE91dHB1dHNcbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnV2Vic2l0ZVVybCcsIHtcbiAgICAgIHZhbHVlOiB0aGlzLndlYnNpdGVVcmwsXG4gICAgICBkZXNjcmlwdGlvbjogJ0Nsb3VkRnJvbnQgRGlzdHJpYnV0aW9uIFVSTCcsXG4gICAgICBleHBvcnROYW1lOiBgJHtpZH0tV2Vic2l0ZVVybGBcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdEaXN0cmlidXRpb25JZCcsIHtcbiAgICAgIHZhbHVlOiB0aGlzLmRpc3RyaWJ1dGlvbklkLFxuICAgICAgZGVzY3JpcHRpb246ICdDbG91ZEZyb250IERpc3RyaWJ1dGlvbiBJRCBmb3IgY2FjaGUgaW52YWxpZGF0aW9uJyxcbiAgICAgIGV4cG9ydE5hbWU6IGAke2lkfS1EaXN0cmlidXRpb25JZGBcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdBcGlVcmwnLCB7XG4gICAgICB2YWx1ZTogYXBpVXJsLFxuICAgICAgZGVzY3JpcHRpb246ICdCYWNrZW5kIEFQSSBVUkwgZm9yIGZyb250ZW5kIGNvbmZpZ3VyYXRpb24nLFxuICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LUFwaVVybGBcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdTM0J1Y2tldE5hbWUnLCB7XG4gICAgICB2YWx1ZTogc3RhdGljV2Vic2l0ZS5idWNrZXROYW1lLFxuICAgICAgZGVzY3JpcHRpb246ICdTMyBCdWNrZXQgZm9yIGZyb250ZW5kIGhvc3RpbmcnLFxuICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LVMzQnVja2V0TmFtZWBcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdDdXN0b21Eb21haW5VcmwnLCB7XG4gICAgICB2YWx1ZTogY29uZmlnLmRvbWFpbk5hbWUgPyBgaHR0cHM6Ly8ke2NvbmZpZy5kb21haW5OYW1lfWAgOiAnTm90IGNvbmZpZ3VyZWQnLFxuICAgICAgZGVzY3JpcHRpb246ICdDdXN0b20gZG9tYWluIFVSTCAoaWYgY29uZmlndXJlZCknLFxuICAgICAgZXhwb3J0TmFtZTogYCR7aWR9LUN1c3RvbURvbWFpblVybGBcbiAgICB9KTtcbiAgfVxufSJdfQ==