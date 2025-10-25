#!/bin/bash

# CDK Helper Scripts for SrujanaOnline
# Collection of useful CDK operations

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
    echo -e "${BLUE}=== $1 ===${NC}"
}

# Show stack status
show_status() {
    print_header "Stack Status"
    
    echo "Backend Stack:"
    aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region ap-south-1 --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo "Not deployed"
    
    echo "Frontend Stack:"
    aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region ap-south-1 --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo "Not deployed"
}

# Show stack outputs
show_outputs() {
    print_header "Stack Outputs"
    
    echo "Backend Stack Outputs:"
    aws cloudformation describe-stacks --stack-name SrujanaOnlineBackendStack --region ap-south-1 --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' --output table 2>/dev/null || echo "Backend stack not found"
    
    echo ""
    echo "Frontend Stack Outputs:"
    aws cloudformation describe-stacks --stack-name SrujanaOnlineFrontendStack --region ap-south-1 --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' --output table 2>/dev/null || echo "Frontend stack not found"
}

# Show stack resources
show_resources() {
    local stack_name=$1
    if [ -z "$stack_name" ]; then
        print_error "Please specify stack name: backend or frontend"
        exit 1
    fi
    
    case "$stack_name" in
        "backend")
            stack_name="SrujanaOnlineBackendStack"
            ;;
        "frontend")
            stack_name="SrujanaOnlineFrontendStack"
            ;;
    esac
    
    print_header "Resources in $stack_name"
    aws cloudformation describe-stack-resources --stack-name "$stack_name" --region ap-south-1 --query 'StackResources[*].[ResourceType,LogicalResourceId,ResourceStatus]' --output table
}

# Show CloudWatch logs
show_logs() {
    print_header "Recent Lambda Logs"
    
    # Get the Lambda function name from the stack
    local function_name=$(aws cloudformation describe-stack-resources --stack-name SrujanaOnlineBackendStack --region ap-south-1 --query 'StackResources[?ResourceType==`AWS::Lambda::Function`].PhysicalResourceId' --output text 2>/dev/null)
    
    if [ -n "$function_name" ]; then
        print_status "Showing logs for function: $function_name"
        aws logs tail "/aws/lambda/$function_name" --region ap-south-1 --since 1h
    else
        print_warning "Lambda function not found or backend stack not deployed"
    fi
}

# Validate CDK setup
validate_setup() {
    print_header "Validating CDK Setup"
    
    # Check AWS CLI
    if command -v aws &> /dev/null; then
        print_status "AWS CLI: $(aws --version)"
    else
        print_error "AWS CLI not found"
        return 1
    fi
    
    # Check AWS credentials
    if aws sts get-caller-identity &> /dev/null; then
        local account=$(aws sts get-caller-identity --query Account --output text)
        local region=$(aws configure get region)
        print_status "AWS Account: $account"
        print_status "AWS Region: $region"
    else
        print_error "AWS credentials not configured"
        return 1
    fi
    
    # Check CDK bootstrap
    if aws cloudformation describe-stacks --stack-name CDKToolkit --region ap-south-1 &> /dev/null; then
        print_status "CDK Bootstrap: Ready"
    else
        print_warning "CDK not bootstrapped for ap-south-1"
    fi
    
    # Check Node.js and npm
    print_status "Node.js: $(node --version)"
    print_status "npm: $(npm --version)"
    
    # Check CDK version
    if command -v cdk &> /dev/null; then
        print_status "CDK CLI: $(cdk --version)"
    else
        print_status "CDK CLI: Using npx"
    fi
}

# Clean up CDK artifacts
cleanup() {
    print_header "Cleaning Up CDK Artifacts"
    
    print_status "Removing cdk.out directory..."
    rm -rf cdk.out
    
    print_status "Removing node_modules (will need npm install)..."
    rm -rf node_modules
    
    print_status "Removing build artifacts..."
    rm -rf lib/**/*.js lib/**/*.d.ts test/**/*.js test/**/*.d.ts bin/**/*.js bin/**/*.d.ts
    
    print_status "Cleanup completed"
}

# Monitor deployment progress
monitor_deployment() {
    print_header "Monitoring Deployment Progress"
    
    local backend_stack="SrujanaOnlineBackendStack"
    local frontend_stack="SrujanaOnlineFrontendStack"
    
    while true; do
        local backend_status=$(aws cloudformation describe-stacks --stack-name "$backend_stack" --region ap-south-1 --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo "NOT_FOUND")
        local frontend_status=$(aws cloudformation describe-stacks --stack-name "$frontend_stack" --region ap-south-1 --query 'Stacks[0].StackStatus' --output text 2>/dev/null || echo "NOT_FOUND")
        
        clear
        echo "=== Deployment Status Monitor ==="
        echo "Timestamp: $(date)"
        echo ""
        echo "Backend Stack:  $backend_status"
        echo "Frontend Stack: $frontend_status"
        echo ""
        
        # Check if deployment is complete
        if [[ "$backend_status" == "CREATE_COMPLETE" || "$backend_status" == "UPDATE_COMPLETE" ]] && \
           [[ "$frontend_status" == "CREATE_COMPLETE" || "$frontend_status" == "UPDATE_COMPLETE" ]]; then
            print_status "✓ Deployment completed successfully!"
            break
        elif [[ "$backend_status" == *"FAILED"* ]] || [[ "$frontend_status" == *"FAILED"* ]]; then
            print_error "✗ Deployment failed!"
            break
        elif [[ "$backend_status" == *"ROLLBACK"* ]] || [[ "$frontend_status" == *"ROLLBACK"* ]]; then
            print_warning "⚠ Deployment is rolling back!"
            break
        fi
        
        echo "Press Ctrl+C to stop monitoring..."
        sleep 10
    done
}

# Show stack events
show_events() {
    local stack_name=$1
    if [ -z "$stack_name" ]; then
        print_error "Please specify stack name: backend or frontend"
        exit 1
    fi
    
    case "$stack_name" in
        "backend")
            stack_name="SrujanaOnlineBackendStack"
            ;;
        "frontend")
            stack_name="SrujanaOnlineFrontendStack"
            ;;
    esac
    
    print_header "Recent Events for $stack_name"
    aws cloudformation describe-stack-events --stack-name "$stack_name" --region ap-south-1 --query 'StackEvents[0:10].[Timestamp,ResourceStatus,ResourceType,LogicalResourceId,ResourceStatusReason]' --output table
}

# Show stack drift detection
detect_drift() {
    local stack_name=$1
    if [ -z "$stack_name" ]; then
        print_error "Please specify stack name: backend or frontend"
        exit 1
    fi
    
    case "$stack_name" in
        "backend")
            stack_name="SrujanaOnlineBackendStack"
            ;;
        "frontend")
            stack_name="SrujanaOnlineFrontendStack"
            ;;
    esac
    
    print_header "Drift Detection for $stack_name"
    
    # Start drift detection
    local drift_id=$(aws cloudformation detect-stack-drift --stack-name "$stack_name" --region ap-south-1 --query 'StackDriftDetectionId' --output text)
    
    if [ -n "$drift_id" ]; then
        print_status "Drift detection started with ID: $drift_id"
        print_status "Waiting for drift detection to complete..."
        
        # Wait for completion
        aws cloudformation wait stack-drift-detection-complete --stack-drift-detection-id "$drift_id" --region ap-south-1
        
        # Show results
        aws cloudformation describe-stack-drift-detection-status --stack-drift-detection-id "$drift_id" --region ap-south-1 --query '[StackDriftStatus,DriftedStackResourceCount]' --output table
    else
        print_error "Failed to start drift detection"
    fi
}

# Show cost estimation
show_costs() {
    print_header "Cost Estimation"
    
    # This is a basic cost estimation - in production you might want to use AWS Cost Explorer API
    print_status "Estimated monthly costs for SrujanaOnline infrastructure:"
    echo ""
    echo "Lambda Function:"
    echo "  - 1M requests/month: ~$0.20"
    echo "  - 512MB memory, 30s avg duration: ~$8.33"
    echo ""
    echo "API Gateway:"
    echo "  - 1M requests/month: ~$3.50"
    echo ""
    echo "S3 Storage:"
    echo "  - 10GB storage: ~$0.23"
    echo "  - 100K requests: ~$0.04"
    echo ""
    echo "CloudFront:"
    echo "  - 10GB data transfer: ~$0.85"
    echo "  - 100K requests: ~$0.01"
    echo ""
    echo "CloudWatch:"
    echo "  - Basic monitoring: ~$3.00"
    echo ""
    echo "Estimated Total: ~$16.16/month"
    echo ""
    print_warning "This is a rough estimate. Actual costs may vary based on usage."
    print_status "Use AWS Cost Explorer for detailed cost analysis."
}

# Backup configuration
backup_config() {
    print_header "Backing Up Configuration"
    
    local backup_dir="./backups/$(date +%Y%m%d_%H%M%S)"
    mkdir -p "$backup_dir"
    
    # Backup CDK configuration
    cp cdk.json "$backup_dir/"
    cp package.json "$backup_dir/"
    cp -r lib "$backup_dir/"
    cp -r bin "$backup_dir/"
    
    # Backup environment files if they exist
    if [ -d "config" ]; then
        cp -r config "$backup_dir/"
    fi
    
    # Export stack templates
    if npx cdk synth --quiet > /dev/null 2>&1; then
        cp -r cdk.out "$backup_dir/"
    fi
    
    print_status "Configuration backed up to: $backup_dir"
}

# Show help
show_help() {
    echo "CDK Helper Scripts for SrujanaOnline"
    echo ""
    echo "Usage: $0 <command> [arguments]"
    echo ""
    echo "Commands:"
    echo "  status         - Show stack deployment status"
    echo "  outputs        - Show stack outputs (URLs, resource names)"
    echo "  resources      - Show resources in a stack (backend|frontend)"
    echo "  logs           - Show recent Lambda function logs"
    echo "  events         - Show recent stack events (backend|frontend)"
    echo "  monitor        - Monitor deployment progress in real-time"
    echo "  drift          - Detect configuration drift (backend|frontend)"
    echo "  costs          - Show estimated costs"
    echo "  validate       - Validate CDK setup and AWS configuration"
    echo "  backup         - Backup current configuration"
    echo "  cleanup        - Clean up CDK build artifacts"
    echo "  help           - Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 status"
    echo "  $0 resources backend"
    echo "  $0 logs"
    echo "  $0 events frontend"
    echo "  $0 monitor"
    echo "  $0 drift backend"
}

# Main command handler
case "${1:-help}" in
    "status")
        show_status
        ;;
    "outputs")
        show_outputs
        ;;
    "resources")
        show_resources "$2"
        ;;
    "logs")
        show_logs
        ;;
    "events")
        show_events "$2"
        ;;
    "monitor")
        monitor_deployment
        ;;
    "drift")
        detect_drift "$2"
        ;;
    "costs")
        show_costs
        ;;
    "validate")
        validate_setup
        ;;
    "backup")
        backup_config
        ;;
    "cleanup")
        cleanup
        ;;
    "help"|*)
        show_help
        ;;
esac