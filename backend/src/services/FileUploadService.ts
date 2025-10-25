import * as path from 'path'
import { v4 as uuidv4 } from 'uuid'
import { createS3Service, S3Service } from '../utils/s3Service'

// File type definitions
export type FileType = 'song' | 'lyrics' | 'thumbnail'

export interface FileMetadata {
  originalName: string
  size: number
  mimeType: string
  key?: string // S3 key for file deletion
  duration?: number // for audio/video files
  dimensions?: {
    width: number
    height: number
  } // for image files
  uploadedAt: Date
}

export interface UploadResult {
  success: boolean
  url?: string
  key?: string
  error?: string
  metadata?: FileMetadata
}

export interface ValidationResult {
  isValid: boolean
  error?: string
}

export interface UploadProgress {
  file: File | Express.Multer.File
  progress: number
  status: 'uploading' | 'completed' | 'error'
  url?: string
  error?: string
}

// File type configurations
const FILE_CONFIGS = {
  song: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedMimeTypes: [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/m4a',
      'audio/flac',
      'video/mp4',
      'video/avi',
      'video/mov',
      'video/webm',
    ],
    allowedExtensions: [
      '.mp3',
      '.wav',
      '.m4a',
      '.flac',
      '.mp4',
      '.avi',
      '.mov',
      '.webm',
    ],
    s3Prefix: 'songs/',
  },
  lyrics: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedMimeTypes: [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
    s3Prefix: 'lyrics/',
  },
  thumbnail: {
    maxSize: 5 * 1024 * 1024, // 5MB
    allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    s3Prefix: 'thumbnails/',
  },
}

export class FileUploadService {
  private s3Service: S3Service

  constructor() {
    this.s3Service = createS3Service()
  }

  /**
   * Validate file based on type requirements
   */
  validateFile(file: Express.Multer.File, type: FileType): ValidationResult {
    const config = FILE_CONFIGS[type]

    if (!config) {
      return {
        isValid: false,
        error: `Invalid file type: ${type}`,
      }
    }

    // Check file size
    if (file.size > config.maxSize) {
      const maxSizeMB = Math.round(config.maxSize / (1024 * 1024))
      const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100
      return {
        isValid: false,
        error: `File size must be under ${maxSizeMB}MB. Current size: ${fileSizeMB}MB`,
      }
    }

    // Check MIME type
    if (!config.allowedMimeTypes.includes(file.mimetype)) {
      return {
        isValid: false,
        error: `Invalid file format. Allowed formats: ${config.allowedExtensions.join(', ')}`,
      }
    }

    // Check file extension
    const fileExtension = path.extname(file.originalname).toLowerCase()
    if (!config.allowedExtensions.includes(fileExtension)) {
      return {
        isValid: false,
        error: `Invalid file extension. Allowed extensions: ${config.allowedExtensions.join(', ')}`,
      }
    }

    return { isValid: true }
  }

  /**
   * Generate S3 key for file upload
   */
  private generateS3Key(
    type: FileType,
    originalName: string,
    songId?: string
  ): string {
    const config = FILE_CONFIGS[type]
    const fileExtension = path.extname(originalName).toLowerCase()
    const uniqueId = uuidv4().substring(0, 8)
    const timestamp = Date.now()

    if (songId) {
      return `${config.s3Prefix}${songId}/${type}-${uniqueId}-${timestamp}${fileExtension}`
    }

    return `${config.s3Prefix}${type}-${uniqueId}-${timestamp}${fileExtension}`
  }

  /**
   * Extract file metadata
   */
  private async extractFileMetadata(
    file: Express.Multer.File,
    type: FileType,
    s3Key?: string
  ): Promise<FileMetadata> {
    const metadata: FileMetadata = {
      originalName: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
      key: s3Key,
      uploadedAt: new Date(),
    }

    // For audio/video files, we would need additional libraries to extract duration
    // For now, we'll set duration as undefined and it can be extracted client-side
    if (
      type === 'song' &&
      (file.mimetype.startsWith('audio/') || file.mimetype.startsWith('video/'))
    ) {
      // TODO: Implement duration extraction using ffprobe or similar
      metadata.duration = undefined
    }

    // For image files, we would need additional libraries to extract dimensions
    // For now, we'll set dimensions as undefined and it can be extracted client-side
    if (
      (type === 'lyrics' || type === 'thumbnail') &&
      file.mimetype.startsWith('image/')
    ) {
      // TODO: Implement image dimension extraction using sharp or similar
      metadata.dimensions = undefined
    }

    return metadata
  }

  /**
   * Upload song file (audio/video)
   */
  async uploadSongFile(
    file: Express.Multer.File,
    songId: string
  ): Promise<UploadResult> {
    try {
      // Validate file
      const validation = this.validateFile(file, 'song')
      if (!validation.isValid) {
        return {
          success: false,
          error: validation.error,
        }
      }

      // Generate S3 key
      const s3Key = this.generateS3Key('song', file.originalname, songId)

      // Extract metadata
      const metadata = await this.extractFileMetadata(file, 'song', s3Key)

      // Upload to S3
      const uploadResult = await this.s3Service.uploadFile(
        file.buffer,
        s3Key,
        file.mimetype,
        songId
      )

      return {
        success: true,
        url: uploadResult.url,
        key: uploadResult.key,
        metadata,
      }
    } catch (error) {
      console.error('Song file upload error:', error)
      return {
        success: false,
        error:
          error instanceof Error ? error.message : 'Failed to upload song file',
      }
    }
  }

  /**
   * Upload lyrics file (image)
   */
  async uploadLyricsFile(
    file: Express.Multer.File,
    songId: string
  ): Promise<UploadResult> {
    try {
      // Validate file
      const validation = this.validateFile(file, 'lyrics')
      if (!validation.isValid) {
        return {
          success: false,
          error: validation.error,
        }
      }

      // Generate S3 key
      const s3Key = this.generateS3Key('lyrics', file.originalname, songId)

      // Extract metadata
      const metadata = await this.extractFileMetadata(file, 'lyrics', s3Key)

      // Upload to S3
      const uploadResult = await this.s3Service.uploadFile(
        file.buffer,
        s3Key,
        file.mimetype,
        songId
      )

      return {
        success: true,
        url: uploadResult.url,
        key: uploadResult.key,
        metadata,
      }
    } catch (error) {
      console.error('Lyrics file upload error:', error)
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to upload lyrics file',
      }
    }
  }

  /**
   * Upload thumbnail file (image)
   */
  async uploadThumbnailFile(
    file: Express.Multer.File,
    songId: string
  ): Promise<UploadResult> {
    try {
      // Validate file
      const validation = this.validateFile(file, 'thumbnail')
      if (!validation.isValid) {
        return {
          success: false,
          error: validation.error,
        }
      }

      // Generate S3 key
      const s3Key = this.generateS3Key('thumbnail', file.originalname, songId)

      // Extract metadata
      const metadata = await this.extractFileMetadata(file, 'thumbnail', s3Key)

      // Upload to S3
      const uploadResult = await this.s3Service.uploadFile(
        file.buffer,
        s3Key,
        file.mimetype,
        songId
      )

      return {
        success: true,
        url: uploadResult.url,
        key: uploadResult.key,
        metadata,
      }
    } catch (error) {
      console.error('Thumbnail file upload error:', error)
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to upload thumbnail file',
      }
    }
  }

  /**
   * Delete file from S3
   */
  async deleteFile(s3Key: string): Promise<boolean> {
    try {
      await this.s3Service.deleteFile(s3Key)
      return true
    } catch (error) {
      console.error('File deletion error:', error)
      return false
    }
  }

  /**
   * Check if file exists in S3
   */
  async fileExists(s3Key: string): Promise<boolean> {
    try {
      return await this.s3Service.fileExists(s3Key)
    } catch (error) {
      console.error('File existence check error:', error)
      return false
    }
  }

  /**
   * Get file metadata from S3
   */
  async getFileMetadata(
    s3Key: string
  ): Promise<{ size: number; lastModified: Date; contentType: string } | null> {
    try {
      return await this.s3Service.getFileMetadata(s3Key)
    } catch (error) {
      console.error('File metadata retrieval error:', error)
      return null
    }
  }

  /**
   * Generate presigned URL for file access
   */
  async generatePresignedUrl(
    s3Key: string,
    expiresIn: number = 3600
  ): Promise<string | null> {
    try {
      return await this.s3Service.generatePresignedUrl(s3Key, expiresIn)
    } catch (error) {
      console.error('Presigned URL generation error:', error)
      return null
    }
  }
}

// Create and export service instance
export const fileUploadService = new FileUploadService()
