import * as amplify from '@aws-cdk/aws-amplify-alpha';
import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { StackConfig } from './backend-stack';

export interface FrontendStackProps extends cdk.StackProps {
  config: StackConfig;
  apiUrl: string;
}

export class FrontendStack extends cdk.Stack {
  public readonly websiteUrl: string;
  public readonly amplifyApp: amplify.App;
  public readonly prodBranch: amplify.Branch;

  constructor(scope: Construct, id: string, props: FrontendStackProps) {
    super(scope, id, props);

    const { config, apiUrl } = props;

    // Create Amplify App with Git integration
    this.amplifyApp = new amplify.App(this, 'SrujanaOnlineApp', {
      appName: `srujana-online-${config.environment}`,
      description: 'Srujana Online Music Learning Platform Frontend',
      // GitHub integration will be configured after deployment
      // sourceCodeProvider: new amplify.GitHubSourceCodeProvider({
      //   owner: process.env.GITHUB_OWNER || 'your-github-username',
      //   repository: process.env.GITHUB_REPOSITORY || 'srujana-online',
      //   oauthToken: cdk.SecretValue.secretsManager('github-oauth-token')
      // }),
      buildSpec: cdk.aws_codebuild.BuildSpec.fromObjectToYaml({
        version: '1.0',
        frontend: {
          phases: {
            preBuild: {
              commands: [
                'echo "Installing frontend dependencies..."',
                'cd frontend',
                'npm ci --cache .npm --prefer-offline',
                'echo "Frontend dependencies installed successfully"'
              ]
            },
            build: {
              commands: [
                'echo "Building frontend application..."',
                'npm run build:prod',
                'echo "Frontend build completed successfully"',
                'echo "Build artifacts:"',
                'ls -la dist/'
              ]
            }
          },
          artifacts: {
            baseDirectory: 'frontend/dist',
            files: ['**/*']
          },
          cache: {
            paths: [
              'frontend/node_modules/**/*',
              'frontend/.npm/**/*'
            ]
          }
        }
      }),
      environmentVariables: {
        VITE_API_BASE_URL: apiUrl,
        VITE_APP_NAME: 'Srujana Online',
        VITE_ENVIRONMENT: config.environment,
        VITE_APP_VERSION: '1.0.0'
      },
      autoBranchDeletion: config.environment !== 'prod' // Only enable for non-prod
    });

    // Create production branch configuration
    this.prodBranch = this.amplifyApp.addBranch('main', {
      branchName: 'main',
      stage: 'PRODUCTION',
      autoBuild: true,
      environmentVariables: {
        VITE_API_BASE_URL: apiUrl,
        VITE_APP_NAME: 'Srujana Online',
        VITE_ENVIRONMENT: 'production',
        VITE_APP_VERSION: '1.0.0'
      }
    });

    // Set website URL from Amplify app
    this.websiteUrl = `https://${this.prodBranch.branchName}.${this.amplifyApp.defaultDomain}`;

    // Configure custom domain if provided
    if (config.domainName && config.certificateArn) {
      this.amplifyApp.addDomain(config.domainName, {
        subDomains: [
          {
            branch: this.prodBranch,
            prefix: 'www'
          }
        ]
      });
      
      // Update website URL to use custom domain
      this.websiteUrl = `https://${config.domainName}`;
    }

    // Outputs
    new cdk.CfnOutput(this, 'WebsiteUrl', {
      value: this.websiteUrl,
      description: 'Amplify App URL',
      exportName: `${id}-WebsiteUrl`
    });

    new cdk.CfnOutput(this, 'AmplifyAppId', {
      value: this.amplifyApp.appId,
      description: 'Amplify App ID',
      exportName: `${id}-AmplifyAppId`
    });

    new cdk.CfnOutput(this, 'AmplifyAppName', {
      value: this.amplifyApp.appName,
      description: 'Amplify App Name',
      exportName: `${id}-AmplifyAppName`
    });

    new cdk.CfnOutput(this, 'ApiUrl', {
      value: apiUrl,
      description: 'Backend API URL for frontend configuration',
      exportName: `${id}-ApiUrl`
    });

    new cdk.CfnOutput(this, 'CustomDomainUrl', {
      value: config.domainName ? `https://${config.domainName}` : 'Not configured',
      description: 'Custom domain URL (if configured)',
      exportName: `${id}-CustomDomainUrl`
    });

    new cdk.CfnOutput(this, 'AmplifyBranchUrl', {
      value: `https://${this.prodBranch.branchName}.${this.amplifyApp.defaultDomain}`,
      description: 'Amplify Branch URL',
      exportName: `${id}-AmplifyBranchUrl`
    });
  }
}