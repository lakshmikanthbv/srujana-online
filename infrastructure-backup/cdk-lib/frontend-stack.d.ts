import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { StackConfig } from './backend-stack';
export interface FrontendStackProps extends cdk.StackProps {
    config: StackConfig;
    apiUrl: string;
}
export declare class FrontendStack extends cdk.Stack {
    readonly websiteUrl: string;
    readonly distributionId: string;
    readonly bucket: s3.Bucket;
    readonly distribution: cloudfront.Distribution;
    constructor(scope: Construct, id: string, props: FrontendStackProps);
}
