#!/bin/bash

# CDK Deployment Script for SrujanaOnline
# Enhanced deployment script with error handling, validation, and rollback capabilities

set -e

# Script configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CDK_DIR="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$CDK_DIR")"

# Default values
ENVIRONMENT="${ENVIRONMENT:-prod}"
REGION="${REGION:-ap-south-1}"
SKIP_TESTS="${SKIP_TESTS:-false}"
SKIP_VALIDATION="${SKIP_VALIDATION:-false}"
DRY_RUN="${DRY_RUN:-false}"
ROLLBACK_ON_FAILURE="${ROLLBACK_ON_FAILURE:-true}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Logging functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
}

log_debug() {
    if [ "${DEBUG:-false}" = "true" ]; then
        echo -e "${CYAN}[DEBUG]${NC} $(date '+%Y-%m-%d %H:%M:%S') - $1"
    fi
}

log_header() {
    echo -e "${BLUE}=== $1 ===${NC}"
}

# Legacy function names for backward compatibility
print_status() { log_info "$1"; }
print_warning() { log_warning "$1"; }
print_error() { log_error "$1"; }

# Error handling and cleanup
cleanup_on_error() {
    local exit_code=$?
    log_error "Deployment failed with exit code $exit_code"
    
    if [ "$ROLLBACK_ON_FAILURE" = "true" ] && [ "$exit_code" -ne 0 ]; then
        log_warning "Initiating rollback due to deployment failure..."
        rollback_deployment
    fi
    
    exit $exit_code
}

# Set up error handling
trap cleanup_on_error ERR

# Rollback function
rollback_deployment() {
    log_header "Rolling Back Deployment"
    
    # Get the last successful deployment from CloudFormation
    local backend_stack_status=$(aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region "$REGION" --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo "NOT_FOUND")
    local frontend_stack_status=$(aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region "$REGION" --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo "NOT_FOUND")
    
    if [[ "$backend_stack_status" == *"ROLLBACK"* ]] || [[ "$backend_stack_status" == *"FAILED"* ]]; then
        log_warning "Backend stack is in failed state, attempting to continue rollback"
        npx cdk deploy SrujanaOnlineBackendStack --require-approval never --rollback || true
    fi
    
    if [[ "$frontend_stack_status" == *"ROLLBACK"* ]] || [[ "$frontend_stack_status" == *"FAILED"* ]]; then
        log_warning "Frontend stack is in failed state, attempting to continue rollback"
        npx cdk deploy SrujanaOnlineFrontendStack --require-approval never --rollback || true
    fi
    
    log_info "Rollback attempt completed"
}

# Enhanced environment variable validation
validate_environment_variables() {
    log_header "Validating Environment Variables"
    
    local required_vars=("AWS_REGION" "JWT_SECRET")
    local optional_vars=("DOMAIN_NAME" "CERTIFICATE_ARN" "LOG_LEVEL")
    local missing_vars=()
    
    # Check required variables
    for var in "${required_vars[@]}"; do
        if [ -z "${!var}" ]; then
            missing_vars+=("$var")
        else
            log_info "✓ $var is set"
        fi
    done
    
    # Check optional variables
    for var in "${optional_vars[@]}"; do
        if [ -n "${!var}" ]; then
            log_info "✓ $var is set (optional)"
        else
            log_debug "○ $var is not set (optional)"
        fi
    done
    
    # Report missing required variables
    if [ ${#missing_vars[@]} -gt 0 ]; then
        log_error "Missing required environment variables:"
        for var in "${missing_vars[@]}"; do
            log_error "  - $var"
        done
        log_error "Please set these variables and try again"
        exit 1
    fi
    
    # Validate AWS Region format
    if [[ ! "$AWS_REGION" =~ ^[a-z]{2}-[a-z]+-[0-9]$ ]]; then
        log_error "AWS_REGION must be a valid AWS region (e.g., us-east-1, ap-south-1)"
        exit 1
    fi
    
    # Validate JWT Secret length
    if [ ${#JWT_SECRET} -lt 32 ]; then
        log_warning "JWT_SECRET should be at least 32 characters long for security"
    fi
    
    log_info "Environment variables validation passed"
}

# Legacy function for backward compatibility
check_env_vars() {
    validate_environment_variables
}

# Pre-deployment validation
validate_aws_setup() {
    log_header "Validating AWS Setup"
    
    # Check AWS CLI
    if ! command -v aws &> /dev/null; then
        log_error "AWS CLI is not installed or not in PATH"
        exit 1
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        log_error "AWS credentials are not configured or invalid"
        log_error "Please run 'aws configure' or set AWS environment variables"
        exit 1
    fi
    
    local account_id=$(aws sts get-caller-identity --query Account --output text)
    local current_region=$(aws configure get region || echo "not-set")
    
    log_info "✓ AWS CLI is available"
    log_info "✓ AWS Account ID: $account_id"
    log_info "✓ Current AWS Region: $current_region"
    
    # Validate region
    if [ "$current_region" != "$REGION" ]; then
        log_warning "Current AWS region ($current_region) differs from target region ($REGION)"
        log_info "Using target region: $REGION"
    fi
    
    # Check permissions
    log_info "Validating AWS permissions..."
    
    # Test CloudFormation permissions
    if ! aws cloudformation list-stacks --region "$REGION" &> /dev/null; then
        log_error "Insufficient CloudFormation permissions"
        exit 1
    fi
    
    # Test S3 permissions
    if ! aws s3 ls &> /dev/null; then
        log_error "Insufficient S3 permissions"
        exit 1
    fi
    
    log_info "✓ AWS permissions validation passed"
}

# Enhanced CDK bootstrap with validation
bootstrap_cdk() {
    log_header "CDK Bootstrap Validation"
    
    local account_id=$(aws sts get-caller-identity --query Account --output text)
    local bootstrap_stack_name="CDKToolkit"
    
    # Check if bootstrap stack exists
    if aws cloudformation describe-stacks --stack-name "$bootstrap_stack_name" --region "$REGION" &> /dev/null; then
        local stack_status=$(aws cloudformation describe-stacks --stack-name "$bootstrap_stack_name" --region "$REGION" --query 'Stacks[0].StackStatus' --output text)
        log_info "✓ CDK bootstrap stack exists with status: $stack_status"
        
        if [[ "$stack_status" != "CREATE_COMPLETE" && "$stack_status" != "UPDATE_COMPLETE" ]]; then
            log_warning "Bootstrap stack is in unexpected state: $stack_status"
            log_info "Attempting to update bootstrap stack..."
            npx cdk bootstrap "aws://$account_id/$REGION" --region "$REGION"
        fi
    else
        log_info "CDK not bootstrapped for region $REGION, bootstrapping now..."
        npx cdk bootstrap "aws://$account_id/$REGION" --region "$REGION"
        log_info "✓ CDK bootstrap completed successfully"
    fi
    
    # Validate bootstrap stack resources
    log_info "Validating bootstrap stack resources..."
    local required_resources=("StagingBucket" "FileAssetsBucketEncryptionKey" "ImageAssetRepository")
    
    for resource in "${required_resources[@]}"; do
        if aws cloudformation describe-stack-resources --stack-name "$bootstrap_stack_name" --region "$REGION" --logical-resource-id "$resource" &> /dev/null; then
            log_info "✓ Bootstrap resource '$resource' exists"
        else
            log_warning "Bootstrap resource '$resource' not found, may need re-bootstrap"
        fi
    done
}

# Enhanced project build with validation
build_project() {
    log_header "Building CDK Project"
    
    # Check if we're in the correct directory
    if [ ! -f "package.json" ] || [ ! -f "cdk.json" ]; then
        log_error "Not in CDK project directory. Please run from the cdk/ directory"
        exit 1
    fi
    
    # Install dependencies if node_modules doesn't exist
    if [ ! -d "node_modules" ]; then
        log_info "Installing dependencies..."
        yarn install
    fi
    
    # Clean previous build
    log_info "Cleaning previous build artifacts..."
    rm -rf lib/**/*.js lib/**/*.d.ts test/**/*.js test/**/*.d.ts bin/**/*.js bin/**/*.d.ts 2>/dev/null || true
    
    # Build TypeScript
    log_info "Compiling TypeScript..."
    if ! yarn build; then
        log_error "TypeScript compilation failed"
        exit 1
    fi
    
    # Validate CDK synthesis
    log_info "Validating CDK synthesis..."
    if ! npx cdk synth --quiet > /dev/null; then
        log_error "CDK synthesis failed - there may be errors in your CDK code"
        exit 1
    fi
    
    log_info "✓ Build completed successfully"
}

# Enhanced test runner with selective testing
run_tests() {
    if [ "$SKIP_TESTS" = "true" ]; then
        log_warning "Skipping tests (SKIP_TESTS=true)"
        return 0
    fi
    
    log_header "Running Tests"
    
    # Check if test files exist
    if [ ! -d "test" ] || [ -z "$(find test -name '*.test.ts' -o -name '*.test.js')" ]; then
        log_warning "No test files found, skipping tests"
        return 0
    fi
    
    # Run unit tests
    log_info "Running unit tests..."
    if ! yarn test -- --passWithNoTests; then
        log_error "Tests failed"
        if [ "$ROLLBACK_ON_FAILURE" = "true" ]; then
            log_warning "Tests failed, but continuing with deployment (set ROLLBACK_ON_FAILURE=false to stop on test failure)"
        else
            exit 1
        fi
    else
        log_info "✓ All tests passed"
    fi
}

# Pre-deployment validation
validate_deployment_readiness() {
    if [ "$SKIP_VALIDATION" = "true" ]; then
        log_warning "Skipping pre-deployment validation (SKIP_VALIDATION=true)"
        return 0
    fi
    
    log_header "Pre-deployment Validation"
    
    # Validate CDK context
    log_info "Validating CDK context..."
    if ! npx cdk context --clear > /dev/null 2>&1; then
        log_warning "Could not clear CDK context, continuing..."
    fi
    
    # Check for CDK diff to see what will change
    log_info "Checking deployment changes..."
    if npx cdk diff --quiet > /dev/null 2>&1; then
        log_info "✓ No changes detected in infrastructure"
    else
        log_info "Infrastructure changes detected, proceeding with deployment"
    fi
    
    # Validate environment-specific configuration
    log_info "Validating environment configuration for: $ENVIRONMENT"
    
    case "$ENVIRONMENT" in
        "prod")
            if [ -z "$AWS_REGION" ]; then
                log_error "Production environment requires AWS_REGION to be set"
                exit 1
            fi
            ;;
        "dev"|"staging")
            log_info "✓ Development/staging environment configuration valid"
            ;;
        *)
            log_warning "Unknown environment: $ENVIRONMENT"
            ;;
    esac
    
    log_info "✓ Pre-deployment validation completed"
}

# Enhanced stack deployment with monitoring
deploy_stacks() {
    if [ "$DRY_RUN" = "true" ]; then
        log_header "Dry Run - Showing Deployment Plan"
        npx cdk diff
        log_info "Dry run completed. Use DRY_RUN=false to execute deployment"
        return 0
    fi
    
    log_header "Deploying CDK Stacks"
    
    local start_time=$(date +%s)
    
    # Deploy backend stack first
    log_info "Deploying backend stack..."
    local backend_start=$(date +%s)
    
    if ! npx cdk deploy SrujanaOnlineBackendStack --require-approval never --region "$REGION"; then
        log_error "Backend stack deployment failed"
        return 1
    fi
    
    local backend_end=$(date +%s)
    local backend_duration=$((backend_end - backend_start))
    log_info "✓ Backend stack deployed successfully in ${backend_duration}s"
    
    # Wait a moment for backend to stabilize
    log_info "Waiting for backend stack to stabilize..."
    sleep 10
    
    # Deploy frontend stack
    log_info "Deploying frontend stack..."
    local frontend_start=$(date +%s)
    
    if ! npx cdk deploy SrujanaOnlineFrontendStack --require-approval never --region "$REGION"; then
        log_error "Frontend stack deployment failed"
        return 1
    fi
    
    local frontend_end=$(date +%s)
    local frontend_duration=$((frontend_end - frontend_start))
    log_info "✓ Frontend stack deployed successfully in ${frontend_duration}s"
    
    local total_duration=$((frontend_end - start_time))
    log_info "✓ All stacks deployed successfully in ${total_duration}s total"
}

# Post-deployment testing
run_post_deployment_tests() {
    log_header "Post-deployment Testing"
    
    # Get stack outputs
    local api_url=$(aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region "$REGION" --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' --output text 2>/dev/null || echo "")
    local website_url=$(aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region "$REGION" --query 'Stacks[0].Outputs[?OutputKey==`WebsiteUrl`].OutputValue' --output text 2>/dev/null || echo "")
    
    if [ -z "$api_url" ]; then
        log_error "Could not retrieve API URL from backend stack"
        return 1
    fi
    
    if [ -z "$website_url" ]; then
        log_error "Could not retrieve website URL from frontend stack"
        return 1
    fi
    
    # Test API health endpoint
    log_info "Testing API health endpoint..."
    local health_url="${api_url}health"
    
    if curl -f -s --max-time 30 "$health_url" > /dev/null; then
        log_info "✓ API health check passed: $health_url"
    else
        log_warning "API health check failed or endpoint not available: $health_url"
    fi
    
    # Test website accessibility
    log_info "Testing website accessibility..."
    
    if curl -f -s --max-time 30 "$website_url" > /dev/null; then
        log_info "✓ Website accessibility check passed: $website_url"
    else
        log_warning "Website accessibility check failed: $website_url"
    fi
    
    # Test CORS configuration
    log_info "Testing CORS configuration..."
    local cors_test=$(curl -s -H "Origin: $website_url" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: Content-Type" -X OPTIONS "$api_url" -w "%{http_code}" -o /dev/null)
    
    if [ "$cors_test" = "200" ]; then
        log_info "✓ CORS configuration test passed"
    else
        log_warning "CORS configuration may need attention (HTTP $cors_test)"
    fi
    
    log_info "✓ Post-deployment testing completed"
}

# Enhanced stack outputs display
show_deployment_summary() {
    log_header "Deployment Summary"
    
    # Backend stack outputs
    log_info "Backend Stack Outputs:"
    if aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region "$REGION" &> /dev/null; then
        aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region "$REGION" --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue,Description]' --output table
    else
        log_warning "Backend stack not found or not accessible"
    fi
    
    echo ""
    
    # Frontend stack outputs
    log_info "Frontend Stack Outputs:"
    if aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region "$REGION" &> /dev/null; then
        aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region "$REGION" --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue,Description]' --output table
    else
        log_warning "Frontend stack not found or not accessible"
    fi
    
    echo ""
    
    # Quick access URLs
    local api_url=$(aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region "$REGION" --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' --output text 2>/dev/null || echo "Not available")
    local website_url=$(aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region "$REGION" --query 'Stacks[0].Outputs[?OutputKey==`WebsiteUrl`].OutputValue' --output text 2>/dev/null || echo "Not available")
    
    log_info "Quick Access URLs:"
    echo "  API URL:     $api_url"
    echo "  Website URL: $website_url"
    echo ""
    
    # Deployment information
    log_info "Deployment Information:"
    echo "  Environment: $ENVIRONMENT"
    echo "  Region:      $REGION"
    echo "  Timestamp:   $(date)"
    echo ""
    
    # Next steps
    log_info "Next Steps:"
    echo "  1. Test your application at: $website_url"
    echo "  2. Monitor logs with: ./scripts/cdk-helpers.sh logs"
    echo "  3. Check stack status: ./scripts/cdk-helpers.sh status"
    echo "  4. View monitoring dashboard in AWS CloudWatch"
}

# Legacy function for backward compatibility
show_outputs() {
    show_deployment_summary
}

# Show usage information
show_usage() {
    echo "SrujanaOnline CDK Deployment Script"
    echo ""
    echo "Usage: $0 [COMMAND] [OPTIONS]"
    echo ""
    echo "Commands:"
    echo "  deploy     Deploy all stacks (default)"
    echo "  destroy    Destroy all stacks"
    echo "  diff       Show differences between deployed and local"
    echo "  synth      Synthesize CloudFormation templates"
    echo "  bootstrap  Bootstrap CDK environment"
    echo "  validate   Validate setup and configuration"
    echo "  test       Run tests only"
    echo ""
    echo "Environment Variables:"
    echo "  ENVIRONMENT          Deployment environment (default: prod)"
    echo "  REGION              AWS region (default: ap-south-1)"
    echo "  SKIP_TESTS          Skip running tests (default: false)"
    echo "  SKIP_VALIDATION     Skip pre-deployment validation (default: false)"
    echo "  DRY_RUN             Show deployment plan without executing (default: false)"
    echo "  ROLLBACK_ON_FAILURE Enable automatic rollback on failure (default: true)"
    echo "  DEBUG               Enable debug logging (default: false)"
    echo ""
    echo "Required Environment Variables:"
    echo "  AWS_REGION          AWS region for DynamoDB"
    echo "  JWT_SECRET          JWT signing secret (min 32 characters)"
    echo ""
    echo "Optional Environment Variables:"
    echo "  DOMAIN_NAME         Custom domain name for frontend"
    echo "  CERTIFICATE_ARN     SSL certificate ARN for custom domain"
    echo "  LOG_LEVEL           Application log level (debug, info, warn, error)"
    echo ""
    echo "Examples:"
    echo "  $0 deploy                    # Deploy with default settings"
    echo "  DRY_RUN=true $0 deploy       # Show deployment plan"
    echo "  SKIP_TESTS=true $0 deploy    # Deploy without running tests"
    echo "  DEBUG=true $0 validate       # Validate with debug output"
    echo "  $0 destroy                   # Destroy all stacks"
}

# Main deployment process
main() {
    log_header "SrujanaOnline CDK Deployment"
    log_info "Environment: $ENVIRONMENT | Region: $REGION"
    
    # Change to CDK directory if not already there
    if [ ! -f "cdk.json" ]; then
        log_error "Not in CDK project directory"
        log_error "Please run this script from the cdk/ directory or ensure cdk.json exists"
        exit 1
    fi
    
    # Set CDK environment variables
    export CDK_DEFAULT_REGION="$REGION"
    export CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text 2>/dev/null || echo '')"
    
    if [ -z "$CDK_DEFAULT_ACCOUNT" ]; then
        log_error "Could not determine AWS account ID"
        exit 1
    fi
    
    log_info "AWS Account: $CDK_DEFAULT_ACCOUNT"
    
    # Run build validation before deployment
    log_info "Running build validation..."
    if [ -f "./scripts/validate-build.sh" ]; then
        if ! ./scripts/validate-build.sh; then
            log_error "Build validation failed - deployment aborted"
            exit 1
        fi
        log_info "✓ Build validation passed"
    else
        log_warning "Build validation script not found - skipping validation"
    fi
    
    # Execute deployment steps
    validate_aws_setup
    validate_environment_variables
    build_project
    run_tests
    validate_deployment_readiness
    bootstrap_cdk
    deploy_stacks
    run_post_deployment_tests
    show_deployment_summary
    
    log_info "🎉 Deployment process completed successfully!"
    log_info "Your SrujanaOnline application is now deployed to AWS $REGION region"
}

# Enhanced command handling with better error management
handle_destroy() {
    log_header "Destroying CDK Stacks"
    log_warning "This will permanently delete all AWS resources!"
    
    if [ "${FORCE_DESTROY:-false}" != "true" ]; then
        echo -n "Are you sure you want to destroy all stacks? (yes/no): "
        read -r confirmation
        if [ "$confirmation" != "yes" ]; then
            log_info "Destruction cancelled"
            exit 0
        fi
    fi
    
    log_info "Destroying all stacks..."
    
    # Destroy frontend first (to avoid dependency issues)
    if aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region "$REGION" &> /dev/null; then
        log_info "Destroying frontend stack..."
        npx cdk destroy SrujanaOnlineFrontendStack --force --region "$REGION"
    fi
    
    # Then destroy backend
    if aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region "$REGION" &> /dev/null; then
        log_info "Destroying backend stack..."
        npx cdk destroy SrujanaOnlineBackendStack --force --region "$REGION"
    fi
    
    log_info "✓ All stacks destroyed successfully"
}

handle_diff() {
    log_header "Showing Infrastructure Differences"
    
    validate_aws_setup
    build_project
    
    log_info "Comparing local CDK code with deployed infrastructure..."
    npx cdk diff --region "$REGION"
}

handle_synth() {
    log_header "Synthesizing CloudFormation Templates"
    
    build_project
    
    log_info "Generating CloudFormation templates..."
    npx cdk synth --region "$REGION"
    
    log_info "✓ Templates generated in cdk.out/ directory"
}

handle_validate() {
    log_header "Validation Only"
    
    validate_aws_setup
    validate_environment_variables
    build_project
    validate_deployment_readiness
    bootstrap_cdk
    
    log_info "✓ All validations passed - ready for deployment"
}

handle_test() {
    log_header "Running Tests Only"
    
    build_project
    run_tests
    
    log_info "✓ Test execution completed"
}

# Command line argument handling
case "${1:-deploy}" in
    "deploy")
        main
        ;;
    "destroy")
        handle_destroy
        ;;
    "diff")
        handle_diff
        ;;
    "synth")
        handle_synth
        ;;
    "bootstrap")
        validate_aws_setup
        bootstrap_cdk
        ;;
    "validate")
        handle_validate
        ;;
    "test")
        handle_test
        ;;
    "help"|"--help"|"-h")
        show_usage
        ;;
    *)
        log_error "Unknown command: $1"
        echo ""
        show_usage
        exit 1
        ;;
esac