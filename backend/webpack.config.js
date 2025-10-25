const path = require('path');

module.exports = {
  entry: './dist/lambda.js', // Use the compiled JS file as entry point
  target: 'node',
  mode: 'production',
  // Remove nodeExternals to include all dependencies in the bundle
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'lambda-bundle.js',
    libraryTarget: 'commonjs2'
  },
  resolve: {
    extensions: ['.js', '.json']
  },
  optimization: {
    minimize: false // Keep readable for debugging
  }
};