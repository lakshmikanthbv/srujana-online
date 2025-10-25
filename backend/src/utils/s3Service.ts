import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { v4 as uuidv4 } from 'uuid'

interface S3Config {
  region: string
  accessKeyId: string
  secretAccessKey: string
  bucketName: string
  lyricsPrefix: string
}

interface UploadResult {
  key: string
  url: string
  size: number
}

interface FileValidationResult {
  isValid: boolean
  error?: string
}

class S3Service {
  private s3Client: S3Client
  private bucketName: string
  private lyricsPrefix: string

  constructor(config: S3Config) {
    // Configure S3 client with performance optimizations
    const clientConfig: any = {
      region: config.region,
      // Performance optimizations
      maxAttempts: 3, // Reduce retry attempts for faster failures
      requestTimeout: 30000, // 30 second timeout
      // Connection reuse for better performance
      keepAlive: true,
      // Disable endpoint discovery for faster connections
      endpointDiscoveryEnabled: false,
    }

    // Only set explicit credentials if they are provided
    if (config.accessKeyId && config.secretAccessKey) {
      clientConfig.credentials = {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      }
    }
    // If no explicit credentials, AWS SDK will automatically use:
    // 1. AWS CLI credentials (~/.aws/credentials)
    // 2. IAM roles (in AWS environment)
    // 3. Environment variables

    this.s3Client = new S3Client(clientConfig)
    this.bucketName = config.bucketName
    this.lyricsPrefix = config.lyricsPrefix
  }

  /**
   * Validate uploaded file for lyrics
   */
  validateImageFile(file: Express.Multer.File): FileValidationResult {
    const maxSize = 50 * 1024 // 50KB
    const allowedMimeTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
    ]

    if (!allowedMimeTypes.includes(file.mimetype)) {
      return {
        isValid: false,
        error: 'Only image files (JPEG, PNG, GIF, WebP) are allowed',
      }
    }

    if (file.size > maxSize) {
      return {
        isValid: false,
        error: `File size must be under 50KB. Current size: ${Math.round(file.size / 1024)}KB`,
      }
    }

    return { isValid: true }
  }

  /**
   * Generate unique S3 key for lyrics file
   */
  generateLyricsKey(
    songTitle: string,
    language: 'english' | 'kannada',
    originalName: string
  ): string {
    const sanitizedTitle = songTitle
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .toLowerCase()
    const fileExtension = originalName.split('.').pop()?.toLowerCase() || 'jpg'
    const uniqueId = uuidv4().substring(0, 8)

    return `${this.lyricsPrefix}${sanitizedTitle}/${language}/${uniqueId}.${fileExtension}`
  }

  /**
   * Upload file to S3 with enhanced security and performance optimization
   */
  async uploadFile(
    file: Buffer,
    key: string,
    contentType: string,
    userId?: string
  ): Promise<UploadResult> {
    try {
      // Enhanced security metadata
      const metadata: Record<string, string> = {
        uploadedAt: new Date().toISOString(),
        contentType: contentType,
        fileSize: file.length.toString(),
      }

      if (userId) {
        metadata.uploadedBy = userId
      }

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: file,
        ContentType: contentType,
        ServerSideEncryption: 'AES256',
        Metadata: metadata,
        // Performance optimizations
        CacheControl: 'max-age=31536000, immutable', // 1 year cache with immutable flag
        ContentDisposition: 'inline', // Prevent download, force inline display
        // Add checksum for integrity (faster than SHA256)
        ChecksumAlgorithm: 'CRC32',
        // Storage class optimization for frequently accessed files
        StorageClass: 'STANDARD',
        // Tagging for lifecycle management
        Tagging: 'Status=pending&Type=lyrics',
      })

      // Use Promise.race for timeout handling
      const uploadPromise = this.s3Client.send(command)
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('S3 upload timeout')), 25000) // 25 second timeout
      })

      await Promise.race([uploadPromise, timeoutPromise])

      // Generate presigned URL instead of public URL for better security
      const url = await this.generatePresignedUrl(key, 3600) // 1 hour expiry

      return {
        key,
        url,
        size: file.length,
      }
    } catch (error) {
      console.error('S3 upload error:', error)
      if (error instanceof Error && error.message.includes('timeout')) {
        throw new Error('File upload timed out. Please try again.')
      }
      throw new Error('Failed to upload file to S3')
    }
  }

  /**
   * Delete file from S3
   */
  async deleteFile(key: string): Promise<void> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })

      await this.s3Client.send(command)
    } catch (error) {
      console.error('S3 delete error:', error)
      throw new Error('Failed to delete file from S3')
    }
  }

  /**
   * Generate presigned URL for secure file access
   */
  async generatePresignedUrl(
    key: string,
    expiresIn: number = 3600
  ): Promise<string> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })

      const signedUrl = await getSignedUrl(this.s3Client, command, {
        expiresIn,
      })
      return signedUrl
    } catch (error) {
      console.error('S3 presigned URL error:', error)
      throw new Error('Failed to generate presigned URL')
    }
  }

  /**
   * Check if file exists in S3
   */
  async fileExists(key: string): Promise<boolean> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })

      await this.s3Client.send(command)
      return true
    } catch (error) {
      return false
    }
  }

  /**
   * Get file metadata from S3
   */
  async getFileMetadata(
    key: string
  ): Promise<{ size: number; lastModified: Date; contentType: string } | null> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })

      const response = await this.s3Client.send(command)

      return {
        size: response.ContentLength || 0,
        lastModified: response.LastModified || new Date(),
        contentType: response.ContentType || 'application/octet-stream',
      }
    } catch (error) {
      console.error('S3 metadata error:', error)
      return null
    }
  }
}

// Create and export S3 service instance
const createS3Service = (): S3Service => {
  const config: S3Config = {
    region: process.env.AWS_REGION || 'ap-south-1',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    bucketName:
      process.env.S3_BUCKET_NAME || 'srujana-online-lyrics-dev-apsouth1',
    lyricsPrefix: process.env.S3_LYRICS_PREFIX || 'lyrics/',
  }

  // Validate bucket name is required
  if (!config.bucketName) {
    throw new Error(
      'S3_BUCKET_NAME is required. Please check environment variables.'
    )
  }

  // Credentials are optional - AWS SDK will use AWS CLI credentials if not provided
  if (!config.accessKeyId && !config.secretAccessKey) {
    console.log('Using AWS CLI credentials or IAM role for S3 access')
  } else if (!config.accessKeyId || !config.secretAccessKey) {
    throw new Error(
      'Both AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be provided, or both should be empty to use AWS CLI credentials.'
    )
  }

  return new S3Service(config)
}

export { createS3Service, S3Service }
export type { FileValidationResult, UploadResult }
