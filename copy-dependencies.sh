#!/bin/bash

# Script to copy all necessary dependencies for Express and serverless-http to backend/node_modules

echo "Copying dependencies for Lambda deployment..."

# Create backend node_modules if it doesn't exist
mkdir -p backend/node_modules

# Core dependencies
DEPS=(
    "serverless-http"
    "express"
    "accepts"
    "array-flatten"
    "body-parser"
    "content-disposition"
    "content-type"
    "cookie"
    "cookie-signature"
    "debug"
    "depd"
    "encodeurl"
    "escape-html"
    "etag"
    "finalhandler"
    "fresh"
    "http-errors"
    "merge-descriptors"
    "methods"
    "on-finished"
    "parseurl"
    "path-to-regexp"
    "proxy-addr"
    "qs"
    "range-parser"
    "safe-buffer"
    "send"
    "serve-static"
    "setprototypeof"
    "statuses"
    "type-is"
    "utils-merge"
    "vary"
)

# Transitive dependencies (dependencies of dependencies)
TRANSITIVE_DEPS=(
    "mime-types"
    "mime-db"
    "negotiator"
    "mime"
    "ms"
    "bytes"
    "iconv-lite"
    "raw-body"
    "unpipe"
    "destroy"
    "ee-first"
    "toidentifier"
    "inherits"
    "safer-buffer"
    "forwarded"
    "ipaddr.js"
    "media-typer"
)

# Copy all dependencies
for dep in "${DEPS[@]}" "${TRANSITIVE_DEPS[@]}"; do
    if [ -d "node_modules/$dep" ]; then
        cp -r "node_modules/$dep" backend/node_modules/
        echo "✓ Copied $dep"
    else
        echo "✗ Missing $dep"
    fi
done

echo "Dependency copying completed!"
echo "Total dependencies copied: $(ls backend/node_modules | wc -l)"