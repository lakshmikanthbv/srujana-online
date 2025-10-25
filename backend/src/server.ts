import app from './app'
import config from './config'
import { connectDynamoDB } from './services/DynamoDBService'
import { startMonitoring } from './utils/continuousMonitoring'

const startServer = async (): Promise<void> => {
  try {
    // Connect to DynamoDB
    await connectDynamoDB()

    // Start continuous monitoring
    startMonitoring()

    // Start server
    const server = app.listen(config.PORT, () => {
      console.log(`🚀 Server running on port ${config.PORT}`)
      console.log(`📊 Environment: ${config.NODE_ENV}`)
      console.log(`🔗 API URL: http://localhost:${config.PORT}/api`)
      console.log(`❤️  Health check: http://localhost:${config.PORT}/health`)
      console.log(
        `🏥 Monitoring: http://localhost:${config.PORT}/api/monitoring`
      )
    })

    // Graceful shutdown
    const gracefulShutdown = (signal: string) => {
      console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`)

      server.close(() => {
        console.log('✅ HTTP server closed')
        process.exit(0)
      })

      // Force close after 10 seconds
      setTimeout(() => {
        console.log('⚠️  Forcing shutdown after timeout')
        process.exit(1)
      }, 10000)
    }

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
    process.on('SIGINT', () => gracefulShutdown('SIGINT'))
  } catch (error) {
    console.error('❌ Failed to start server:', error)
    process.exit(1)
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason: unknown, promise: Promise<any>) => {
  console.error('🚨 Unhandled Rejection at:', promise, 'reason:', reason)
  process.exit(1)
})

// Handle uncaught exceptions
process.on('uncaughtException', (error: Error) => {
  console.error('🚨 Uncaught Exception:', error)
  process.exit(1)
})

// Start the server
startServer()
