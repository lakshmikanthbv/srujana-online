#!/bin/bash

# Setup GitHub Integration for AWS Amplify
# This script helps configure GitHub OAuth token and repository settings

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if AWS CLI is installed and configured
check_aws_cli() {
    if ! command -v aws &> /dev/null; then
        print_error "AWS CLI is not installed. Please install it first."
        exit 1
    fi
    
    if ! aws sts get-caller-identity &> /dev/null; then
        print_error "AWS CLI is not configured. Please run 'aws configure' first."
        exit 1
    fi
    
    print_success "AWS CLI is configured"
}

# Create GitHub OAuth token in AWS Secrets Manager
create_github_token_secret() {
    local token="$1"
    local secret_name="github-oauth-token"
    
    print_status "Creating GitHub OAuth token secret in AWS Secrets Manager..."
    
    # Check if secret already exists
    if aws secretsmanager describe-secret --secret-id "$secret_name" &> /dev/null; then
        print_warning "Secret '$secret_name' already exists. Updating..."
        aws secretsmanager update-secret \
            --secret-id "$secret_name" \
            --secret-string "$token" \
            --description "GitHub OAuth token for Amplify Git integration"
    else
        aws secretsmanager create-secret \
            --name "$secret_name" \
            --secret-string "$token" \
            --description "GitHub OAuth token for Amplify Git integration"
    fi
    
    print_success "GitHub OAuth token secret created/updated successfully"
}

# Validate GitHub repository access
validate_github_repo() {
    local owner="$1"
    local repo="$2"
    local token="$3"
    
    print_status "Validating GitHub repository access..."
    
    local response=$(curl -s -H "Authorization: token $token" \
        "https://api.github.com/repos/$owner/$repo")
    
    if echo "$response" | grep -q '"message": "Not Found"'; then
        print_error "Repository $owner/$repo not found or not accessible"
        return 1
    elif echo "$response" | grep -q '"message": "Bad credentials"'; then
        print_error "Invalid GitHub token"
        return 1
    else
        print_success "Repository $owner/$repo is accessible"
        return 0
    fi
}

# Main setup function
main() {
    echo "========================================="
    echo "  GitHub Integration Setup for Amplify  "
    echo "========================================="
    echo
    
    # Check prerequisites
    check_aws_cli
    
    # Get GitHub repository information
    echo "Please provide your GitHub repository information:"
    echo
    
    read -p "GitHub username/organization: " github_owner
    read -p "Repository name: " github_repo
    echo
    
    # Get GitHub OAuth token
    echo "You need a GitHub Personal Access Token with the following permissions:"
    echo "- repo (Full control of private repositories)"
    echo "- admin:repo_hook (Full control of repository hooks)"
    echo
    echo "Create one at: https://github.com/settings/tokens/new"
    echo
    read -s -p "GitHub Personal Access Token: " github_token
    echo
    echo
    
    # Validate inputs
    if [[ -z "$github_owner" || -z "$github_repo" || -z "$github_token" ]]; then
        print_error "All fields are required"
        exit 1
    fi
    
    # Validate GitHub repository access
    if ! validate_github_repo "$github_owner" "$github_repo" "$github_token"; then
        exit 1
    fi
    
    # Create secret in AWS Secrets Manager
    create_github_token_secret "$github_token"
    
    # Set environment variables for CDK deployment
    export GITHUB_OWNER="$github_owner"
    export GITHUB_REPOSITORY="$github_repo"
    
    # Create .env file for CDK
    cat > .env << EOF
# GitHub Integration Configuration
GITHUB_OWNER=$github_owner
GITHUB_REPOSITORY=$github_repo
EOF
    
    print_success ".env file created with GitHub configuration"
    
    echo
    echo "========================================="
    echo "           Setup Complete!               "
    echo "========================================="
    echo
    echo "Next steps:"
    echo "1. Commit and push your code to the main branch of $github_owner/$github_repo"
    echo "2. Run 'npm run deploy:prod' to deploy the Amplify infrastructure"
    echo "3. The first build will be triggered automatically after deployment"
    echo
    echo "Environment variables set:"
    echo "- GITHUB_OWNER=$github_owner"
    echo "- GITHUB_REPOSITORY=$github_repo"
    echo
}

# Run main function
main "$@"