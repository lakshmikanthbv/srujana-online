#!/bin/bash

# Validation script for Amplify deployment
# Tests the deployed infrastructure and provides status report

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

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

echo "========================================="
echo "  Amplify Deployment Validation Report  "
echo "========================================="
echo

# Get stack outputs
print_status "Retrieving stack outputs..."

API_URL=$(aws cloudformation describe-stacks \
    --stack-name SrujanaOnlineBackendStackV2 \
    --region ap-south-1 \
    --query 'Stacks[0].Outputs[?OutputKey==`ApiUrl`].OutputValue' \
    --output text 2>/dev/null || echo "")

WEBSITE_URL=$(aws cloudformation describe-stacks \
    --stack-name SrujanaOnlineFrontendStackV2 \
    --region ap-south-1 \
    --query 'Stacks[0].Outputs[?OutputKey==`WebsiteUrl`].OutputValue' \
    --output text 2>/dev/null || echo "")

AMPLIFY_APP_ID=$(aws cloudformation describe-stacks \
    --stack-name SrujanaOnlineFrontendStackV2 \
    --region ap-south-1 \
    --query 'Stacks[0].Outputs[?OutputKey==`AmplifyAppId`].OutputValue' \
    --output text 2>/dev/null || echo "")

if [ -z "$API_URL" ] || [ -z "$WEBSITE_URL" ] || [ -z "$AMPLIFY_APP_ID" ]; then
    print_error "Could not retrieve stack outputs. Check if stacks are deployed."
    exit 1
fi

print_success "Stack outputs retrieved successfully"
echo "  API URL: $API_URL"
echo "  Website URL: $WEBSITE_URL"
echo "  Amplify App ID: $AMPLIFY_APP_ID"
echo

# Test API accessibility
print_status "Testing API accessibility..."
API_RESPONSE=$(curl -s -w "%{http_code}" -o /dev/null "$API_URL" --max-time 10)

if [ "$API_RESPONSE" = "200" ] || [ "$API_RESPONSE" = "404" ]; then
    print_success "API is accessible (HTTP $API_RESPONSE)"
elif [ "$API_RESPONSE" = "500" ]; then
    print_warning "API is accessible but returning server error (HTTP $API_RESPONSE)"
    print_warning "This is expected if database is not configured yet"
else
    print_error "API accessibility test failed (HTTP $API_RESPONSE)"
fi

# Test website accessibility
print_status "Testing website accessibility..."
WEBSITE_RESPONSE=$(curl -s -w "%{http_code}" -o /dev/null "$WEBSITE_URL" --max-time 10)

if [ "$WEBSITE_RESPONSE" = "200" ]; then
    print_success "Website is accessible (HTTP $WEBSITE_RESPONSE)"
else
    print_error "Website accessibility test failed (HTTP $WEBSITE_RESPONSE)"
fi

# Check Amplify app status
print_status "Checking Amplify app status..."
AMPLIFY_STATUS=$(aws amplify get-app --app-id "$AMPLIFY_APP_ID" --region ap-south-1 --query 'app.status' --output text 2>/dev/null || echo "UNKNOWN")

case "$AMPLIFY_STATUS" in
    "ACTIVE")
        print_success "Amplify app is active"
        ;;
    "CREATING")
        print_warning "Amplify app is still being created"
        ;;
    "UNKNOWN")
        print_error "Could not determine Amplify app status"
        ;;
    *)
        print_warning "Amplify app status: $AMPLIFY_STATUS"
        ;;
esac

# Check if GitHub integration is configured
print_status "Checking GitHub integration..."
REPO_URL=$(aws amplify get-app --app-id "$AMPLIFY_APP_ID" --region ap-south-1 --query 'app.repository' --output text 2>/dev/null || echo "None")

if [ "$REPO_URL" = "None" ] || [ -z "$REPO_URL" ]; then
    print_warning "GitHub integration is not configured"
    print_status "To set up GitHub integration:"
    print_status "1. Run: ./setup-github-token.sh"
    print_status "2. Update CDK frontend stack to enable GitHub integration"
    print_status "3. Redeploy: cd cdk && npm run deploy:prod"
else
    print_success "GitHub integration configured: $REPO_URL"
    
    # Check branch status
    print_status "Checking branch status..."
    BRANCH_STATUS=$(aws amplify list-branches --app-id "$AMPLIFY_APP_ID" --region ap-south-1 --query 'branches[0].stage' --output text 2>/dev/null || echo "UNKNOWN")
    
    if [ "$BRANCH_STATUS" = "PRODUCTION" ]; then
        print_success "Production branch is configured"
    else
        print_warning "Branch status: $BRANCH_STATUS"
    fi
fi

# Check build status if GitHub is configured
if [ "$REPO_URL" != "None" ] && [ -n "$REPO_URL" ]; then
    print_status "Checking recent build status..."
    BUILD_STATUS=$(aws amplify list-jobs --app-id "$AMPLIFY_APP_ID" --branch-name main --region ap-south-1 --query 'jobSummaries[0].status' --output text 2>/dev/null || echo "NONE")
    
    case "$BUILD_STATUS" in
        "SUCCEED")
            print_success "Latest build succeeded"
            ;;
        "RUNNING")
            print_status "Build is currently running"
            ;;
        "FAILED")
            print_error "Latest build failed"
            ;;
        "NONE")
            print_warning "No builds found"
            ;;
        *)
            print_warning "Build status: $BUILD_STATUS"
            ;;
    esac
fi

echo
echo "========================================="
echo "           Validation Summary            "
echo "========================================="
echo

# Summary
if [ "$API_RESPONSE" = "200" ] || [ "$API_RESPONSE" = "404" ] || [ "$API_RESPONSE" = "500" ]; then
    echo "✅ Backend API is deployed and accessible"
else
    echo "❌ Backend API has issues"
fi

if [ "$WEBSITE_RESPONSE" = "200" ]; then
    echo "✅ Frontend website is deployed and accessible"
else
    echo "❌ Frontend website has issues"
fi

if [ "$AMPLIFY_STATUS" = "ACTIVE" ]; then
    echo "✅ Amplify app is active and ready"
else
    echo "⚠️  Amplify app status needs attention"
fi

if [ "$REPO_URL" != "None" ] && [ -n "$REPO_URL" ]; then
    echo "✅ GitHub integration is configured"
else
    echo "⚠️  GitHub integration needs to be set up"
fi

echo
echo "Quick Access URLs:"
echo "🌐 Website: $WEBSITE_URL"
echo "🔗 API: $API_URL"
echo "⚙️  Amplify Console: https://ap-south-1.console.aws.amazon.com/amplify/home?region=ap-south-1#/$AMPLIFY_APP_ID"
echo

if [ "$REPO_URL" = "None" ] || [ -z "$REPO_URL" ]; then
    echo "Next Steps:"
    echo "1. Set up GitHub integration: ./setup-github-token.sh"
    echo "2. Configure repository in CDK and redeploy"
    echo "3. Push code to trigger first build"
fi