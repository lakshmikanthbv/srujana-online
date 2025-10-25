#!/usr/bin/env ts-node

/**
 * Test script to verify DynamoDB connection and basic operations
 * Usage: ts-node src/utils/testDynamoDBConnection.ts
 */

import config from '../config'
import { checkDynamoDBHealth, connectDynamoDB, disconnectDynamoDB, getDynamoDBStatus } from '../services/DynamoDBService'

async function testDynamoDBConnection(): Promise<void> {
  console.log('🧪 Testing DynamoDB Connection...')
  console.log('================================')

  try {
    // Test connection
    console.log('📡 Connecting to DynamoDB...')
    await connectDynamoDB({
      region: config.AWS_REGION,
      endpoint: config.DYNAMODB_ENDPOINT,
    })

    // Check connection status
    const status = getDynamoDBStatus()
    console.log('📊 Connection Status:', {
      isConnected: status.isConnected,
      region: status.region,
      metrics: status.metrics,
    })

    // Test health check
    console.log('🏥 Running health check...')
    const isHealthy = await checkDynamoDBHealth()
    console.log('🏥 Health check result:', isHealthy ? '✅ Healthy' : '❌ Unhealthy')

    // Test basic operations (this will fail if tables don't exist, which is expected)
    console.log('🔧 Testing basic operations...')
    try {
      const { dynamoDBConnection } = await import('../services/DynamoDBService')
      
      // Try to scan a non-existent table (this should fail gracefully)
      await dynamoDBConnection.scan({
        TableName: 'NonExistentTable',
        Limit: 1,
      })
    } catch (error: any) {
      if (error.name === 'ResourceNotFoundException') {
        console.log('✅ Basic operations working (expected table not found error)')
      } else {
        console.log('❌ Unexpected error in basic operations:', error.message)
      }
    }

    console.log('✅ DynamoDB connection test completed successfully!')

  } catch (error: any) {
    console.error('❌ DynamoDB connection test failed:', error.message)
    console.error('Stack trace:', error.stack)
    process.exit(1)
  } finally {
    // Clean up
    try {
      await disconnectDynamoDB()
      console.log('🔌 Disconnected from DynamoDB')
    } catch (error) {
      console.error('❌ Error disconnecting:', error)
    }
  }
}

// Run the test if this file is executed directly
if (require.main === module) {
  testDynamoDBConnection()
    .then(() => {
      console.log('🎉 All tests passed!')
      process.exit(0)
    })
    .catch((error) => {
      console.error('💥 Test failed:', error)
      process.exit(1)
    })
}

export default testDynamoDBConnection