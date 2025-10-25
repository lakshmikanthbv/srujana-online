const serverless = require('serverless-http');
import app from './app';

// Export the serverless handler
export const handler = serverless(app, {
  // Configure serverless-http options
  binary: ['image/*', 'audio/*', 'video/*'],
  request: (request: any, event: any, context: any) => {
    // Add Lambda context to request for debugging
    request.context = context;
    request.event = event;
  }
});