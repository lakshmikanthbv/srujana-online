const serverless = require('serverless-http');

// Simple Express app for testing
const express = require('express');
const app = express();

app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'production',
    message: 'SrujanaOnline API is running'
  });
});

// Basic API info endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'SrujanaOnline API',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString()
  });
});

// Export the handler
module.exports.handler = serverless(app);