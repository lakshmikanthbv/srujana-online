#!/bin/bash

# Build script for Lambda deployment
set -e

echo "🔨 Building Lambda deployment package..."

# Clean previous builds
rm -rf lambda-package
mkdir -p lambda-package

# Copy compiled JavaScript files
echo "📦 Copying compiled files..."
cp -r dist/* lambda-package/

# Copy package.json and install production dependencies
echo "📦 Installing production dependencies..."
cp package.json lambda-package/
cd lambda-package
npm ci --only=production --silent

# Remove unnecessary files to reduce package size
echo "🧹 Cleaning up unnecessary files..."
find node_modules -name "*.md" -delete
find node_modules -name "*.txt" -delete
find node_modules -name "test" -type d -exec rm -rf {} + 2>/dev/null || true
find node_modules -name "tests" -type d -exec rm -rf {} + 2>/dev/null || true
find node_modules -name "*.d.ts" -delete
find node_modules -name "*.map" -delete

cd ..

echo "✅ Lambda package built successfully in lambda-package/"
echo "📊 Package size: $(du -sh lambda-package | cut -f1)"