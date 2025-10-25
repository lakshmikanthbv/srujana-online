import { DynamoDBClient, DynamoDBClientConfig } from '@aws-sdk/client-dynamodb'
import {
    BatchGetCommand,
    BatchGetCommandInput,
    BatchWriteCommand,
    BatchWriteCommandInput,
    DeleteCommand,
    DeleteCommandInput,
    DynamoDBDocumentClient,
    GetCommand,
    GetCommandInput,
    PutCommand,
    PutCommandInput,
    QueryCommand,
    QueryCommandInput,
    ScanCommand,
    ScanCommandInput,
    UpdateCommand,
    UpdateCommandInput,
} from '@aws-sdk/lib-dynamodb'
import config from '../config'

export interface DynamoDBConnectionOptions {
  region?: string
  endpoint?: string
  maxRetries?: number
  timeout?: number
}

export interface DynamoDBMetrics {
  connectionTime: number
  lastConnected: Date
  operationCount: number
  errorCount: number
  successRate: string
}

export interface DynamoDBError extends Error {
  code?: string
  statusCode?: number
  retryable?: boolean
}

class DynamoDBConnection {
  private static instance: DynamoDBConnection
  private client: DynamoDBClient | null = null
  private docClient: DynamoDBDocumentClient | null = null
  private isConnected: boolean = false
  private metrics: DynamoDBMetrics = {
    connectionTime: 0,
    lastConnected: new Date(),
    operationCount: 0,
    errorCount: 0,
    successRate: '0%',
  }

  private constructor() {}

  public static getInstance(): DynamoDBConnection {
    if (!DynamoDBConnection.instance) {
      DynamoDBConnection.instance = new DynamoDBConnection()
    }
    return DynamoDBConnection.instance
  }

  public async connect(options: DynamoDBConnectionOptions = {}): Promise<void> {
    if (this.isConnected && this.client && this.docClient) {
      console.log('📊 DynamoDB already connected')
      return
    }

    const startTime = Date.now()

    try {
      // Configure DynamoDB client based on environment
      const clientConfig: DynamoDBClientConfig = {
        region: options.region || config.AWS_REGION || 'us-east-1',
        maxAttempts: options.maxRetries || 3,
        requestHandler: {
          requestTimeout: options.timeout || 5000, // 5 second timeout
        },
      }

      // Use local DynamoDB endpoint for development if specified
      if (options.endpoint || config.DYNAMODB_ENDPOINT) {
        clientConfig.endpoint = options.endpoint || config.DYNAMODB_ENDPOINT
        console.log(`🔧 Using DynamoDB endpoint: ${clientConfig.endpoint}`)
      }

      // Add credentials configuration for different environments
      if (config.NODE_ENV === 'development' && config.AWS_ACCESS_KEY_ID) {
        clientConfig.credentials = {
          accessKeyId: config.AWS_ACCESS_KEY_ID,
          secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
        }
      }

      // Create DynamoDB client
      this.client = new DynamoDBClient(clientConfig)

      // Create DynamoDB Document client with optimized settings
      this.docClient = DynamoDBDocumentClient.from(this.client, {
        marshallOptions: {
          // Convert empty values to null
          convertEmptyValues: false,
          // Remove undefined values
          removeUndefinedValues: true,
          // Convert class instances to maps
          convertClassInstanceToMap: false,
        },
        unmarshallOptions: {
          // Whether to return numbers as a string instead of converting them to native JavaScript numbers
          wrapNumbers: false,
        },
      })

      // Test connection with a simple operation
      await this.healthCheck()

      this.isConnected = true

      // Update metrics
      const connectionTime = Date.now() - startTime
      this.metrics.connectionTime = connectionTime
      this.metrics.lastConnected = new Date()

      console.log('✅ DynamoDB connected successfully')
      console.log(`⚡ Connection time: ${connectionTime}ms`)
      console.log(`📍 Region: ${clientConfig.region}`)

    } catch (error) {
      this.metrics.errorCount++
      this.isConnected = false
      this.client = null
      this.docClient = null

      console.error('❌ DynamoDB connection failed:', error)
      throw this.handleError(error as Error, 'Connection failed')
    }
  }

  public async disconnect(): Promise<void> {
    if (!this.isConnected) {
      return
    }

    try {
      // DynamoDB client doesn't need explicit disconnection
      // Just clean up references
      this.client = null
      this.docClient = null
      this.isConnected = false

      console.log('✅ DynamoDB disconnected successfully')
    } catch (error) {
      console.error('❌ Error disconnecting from DynamoDB:', error)
      throw error
    }
  }

  public getClient(): DynamoDBClient {
    if (!this.client) {
      throw new Error('DynamoDB client not initialized. Call connect() first.')
    }
    return this.client
  }

  public getDocumentClient(): DynamoDBDocumentClient {
    if (!this.docClient) {
      throw new Error('DynamoDB document client not initialized. Call connect() first.')
    }
    return this.docClient
  }

  public async healthCheck(): Promise<boolean> {
    try {
      if (!this.docClient) {
        return false
      }

      // Simple health check - list tables (this is a lightweight operation)
      const command = new ScanCommand({
        TableName: 'NonExistentTable', // This will fail but confirms connection
        Limit: 1,
      })

      try {
        await this.docClient.send(command)
      } catch (error: any) {
        // We expect this to fail with ResourceNotFoundException
        // This confirms the connection is working
        if (error.name === 'ResourceNotFoundException') {
          return true
        }
        throw error
      }

      return true
    } catch (error) {
      console.error('❌ DynamoDB health check failed:', error)
      return false
    }
  }

  public getConnectionStatus(): {
    isConnected: boolean
    region?: string
    metrics: DynamoDBMetrics
  } {
    return {
      isConnected: this.isConnected,
      region: config.AWS_REGION,
      metrics: { ...this.metrics },
    }
  }

  public updateMetrics(success: boolean): void {
    this.metrics.operationCount++
    if (!success) {
      this.metrics.errorCount++
    }
    
    // Calculate success rate
    const successCount = this.metrics.operationCount - this.metrics.errorCount
    this.metrics.successRate = this.metrics.operationCount > 0
      ? ((successCount / this.metrics.operationCount) * 100).toFixed(2) + '%'
      : '0%'
  }

  public handleError(error: Error, operation: string): DynamoDBError {
    const dynamoError = error as DynamoDBError

    // Map common DynamoDB errors
    switch (dynamoError.name) {
      case 'ResourceNotFoundException':
        dynamoError.message = `Table not found during ${operation}`
        dynamoError.statusCode = 404
        dynamoError.retryable = false
        break
      case 'ConditionalCheckFailedException':
        dynamoError.message = `Conditional check failed during ${operation}`
        dynamoError.statusCode = 400
        dynamoError.retryable = false
        break
      case 'ProvisionedThroughputExceededException':
        dynamoError.message = `Throughput exceeded during ${operation}`
        dynamoError.statusCode = 400
        dynamoError.retryable = true
        break
      case 'ThrottlingException':
        dynamoError.message = `Request throttled during ${operation}`
        dynamoError.statusCode = 400
        dynamoError.retryable = true
        break
      case 'ValidationException':
        dynamoError.message = `Validation error during ${operation}: ${dynamoError.message}`
        dynamoError.statusCode = 400
        dynamoError.retryable = false
        break
      case 'ItemCollectionSizeLimitExceededException':
        dynamoError.message = `Item collection size limit exceeded during ${operation}`
        dynamoError.statusCode = 400
        dynamoError.retryable = false
        break
      case 'RequestLimitExceeded':
        dynamoError.message = `Request limit exceeded during ${operation}`
        dynamoError.statusCode = 400
        dynamoError.retryable = true
        break
      default:
        dynamoError.message = `DynamoDB error during ${operation}: ${dynamoError.message}`
        dynamoError.retryable = false
    }

    this.updateMetrics(false)
    return dynamoError
  }

  // Wrapper methods for common operations with error handling and metrics
  public async get(params: GetCommandInput): Promise<any> {
    try {
      const command = new GetCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'get')
    }
  }

  public async put(params: PutCommandInput): Promise<any> {
    try {
      const command = new PutCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'put')
    }
  }

  public async update(params: UpdateCommandInput): Promise<any> {
    try {
      const command = new UpdateCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'update')
    }
  }

  public async delete(params: DeleteCommandInput): Promise<any> {
    try {
      const command = new DeleteCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'delete')
    }
  }

  public async query(params: QueryCommandInput): Promise<any> {
    try {
      const command = new QueryCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'query')
    }
  }

  public async scan(params: ScanCommandInput): Promise<any> {
    try {
      const command = new ScanCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'scan')
    }
  }

  public async batchGet(params: BatchGetCommandInput): Promise<any> {
    try {
      const command = new BatchGetCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'batchGet')
    }
  }

  public async batchWrite(params: BatchWriteCommandInput): Promise<any> {
    try {
      const command = new BatchWriteCommand(params)
      const result = await this.getDocumentClient().send(command)
      this.updateMetrics(true)
      return result
    } catch (error) {
      throw this.handleError(error as Error, 'batchWrite')
    }
  }
}

// Export singleton instance methods
const dynamoConnection = DynamoDBConnection.getInstance()

export const connectDynamoDB = (options?: DynamoDBConnectionOptions): Promise<void> => {
  return dynamoConnection.connect(options)
}

export const disconnectDynamoDB = (): Promise<void> => {
  return dynamoConnection.disconnect()
}

export const getDynamoDBStatus = () => {
  return dynamoConnection.getConnectionStatus()
}

export const checkDynamoDBHealth = (): Promise<boolean> => {
  return dynamoConnection.healthCheck()
}

export const getDynamoDBClient = (): DynamoDBClient => {
  return dynamoConnection.getClient()
}

export const getDynamoDBDocumentClient = (): DynamoDBDocumentClient => {
  return dynamoConnection.getDocumentClient()
}

// Export the connection instance for direct access to wrapper methods
export const dynamoDBConnection = dynamoConnection

export default dynamoConnection