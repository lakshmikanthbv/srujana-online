#!/bin/bash

# Quick setup script for GitHub OAuth token
# This creates the secret in AWS Secrets Manager

echo "Setting up GitHub OAuth token for Amplify..."
echo
echo "You need a GitHub Personal Access Token with these permissions:"
echo "- repo (Full control of private repositories)"
echo "- admin:repo_hook (Full control of repository hooks)"
echo
echo "Create one at: https://github.com/settings/tokens/new"
echo

read -s -p "Enter your GitHub Personal Access Token: " token
echo
echo

if [ -z "$token" ]; then
    echo "Error: Token cannot be empty"
    exit 1
fi

echo "Creating secret in AWS Secrets Manager..."

aws secretsmanager create-secret \
    --name "github-oauth-token" \
    --secret-string "$token" \
    --description "GitHub OAuth token for Amplify Git integration" \
    --region ap-south-1

if [ $? -eq 0 ]; then
    echo "✅ GitHub OAuth token secret created successfully!"
    echo
    echo "Next steps:"
    echo "1. Update the CDK frontend stack to enable GitHub integration"
    echo "2. Set GITHUB_OWNER and GITHUB_REPOSITORY environment variables"
    echo "3. Redeploy the frontend stack"
else
    echo "❌ Failed to create secret. Check your AWS credentials and try again."
fi