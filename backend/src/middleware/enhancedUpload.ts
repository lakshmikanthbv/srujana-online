import { Request } from 'express'
import multer from 'multer'

// Configure multer for memory storage (files will be uploaded to S3)
const storage = multer.memoryStorage()

// Enhanced file filter for multiple file types
const enhancedFileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const fieldName = file.fieldname

  switch (fieldName) {
    case 'songFile': {
      // Audio/Video files for songs
      const songMimeTypes = [
        'audio/mpeg',
        'audio/mp3',
        'audio/wav',
        'audio/m4a',
        'audio/flac',
        'video/mp4',
        'video/avi',
        'video/mov',
        'video/webm',
      ]
      if (songMimeTypes.includes(file.mimetype)) {
        cb(null, true)
      } else {
        cb(
          new Error(
            'Invalid song file format. Allowed formats: MP3, WAV, M4A, FLAC, MP4, AVI, MOV, WebM'
          )
        )
      }
      break
    }

    case 'lyricsFile': {
      // Image files for lyrics
      const lyricsMimeTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'image/gif',
      ]
      if (lyricsMimeTypes.includes(file.mimetype)) {
        cb(null, true)
      } else {
        cb(
          new Error(
            'Invalid lyrics file format. Allowed formats: JPEG, PNG, WebP, GIF'
          )
        )
      }
      break
    }

    case 'thumbnailFile': {
      // Image files for thumbnails
      const thumbnailMimeTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
      ]
      if (thumbnailMimeTypes.includes(file.mimetype)) {
        cb(null, true)
      } else {
        cb(
          new Error(
            'Invalid thumbnail file format. Allowed formats: JPEG, PNG, WebP'
          )
        )
      }
      break
    }

    default:
      cb(
        new Error(
          `Unexpected field name: ${fieldName}. Expected: songFile, lyricsFile, or thumbnailFile`
        )
      )
  }
}

// Configure multer with enhanced settings
const enhancedUpload = multer({
  storage,
  fileFilter: enhancedFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max file size
    files: 3, // Maximum 3 files (song, lyrics, thumbnail)
    fields: 20, // Allow for form fields
  },
})

// Middleware for multiple file uploads with specific field names
export const uploadEnhancedSong: any = enhancedUpload.fields([
  { name: 'songFile', maxCount: 1 },
  { name: 'lyricsFile', maxCount: 1 },
  { name: 'thumbnailFile', maxCount: 1 },
])

// Enhanced error handler for multer errors
export const handleEnhancedUploadError = (
  error: any,
  _req: Request,
  res: any,
  _next: any
) => {
  if (error instanceof multer.MulterError) {
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        return res.status(400).json({
          success: false,
          error: {
            message: 'File size too large. Maximum size is 10MB per file.',
            code: 'FILE_TOO_LARGE',
            field: error.field,
          },
        })

      case 'LIMIT_FILE_COUNT':
        return res.status(400).json({
          success: false,
          error: {
            message:
              'Too many files. Maximum 3 files allowed (song, lyrics, thumbnail).',
            code: 'TOO_MANY_FILES',
          },
        })

      case 'LIMIT_UNEXPECTED_FILE':
        return res.status(400).json({
          success: false,
          error: {
            message: `Unexpected field name: ${error.field}. Expected: songFile, lyricsFile, or thumbnailFile.`,
            code: 'UNEXPECTED_FIELD',
            field: error.field,
          },
        })

      case 'LIMIT_PART_COUNT':
        return res.status(400).json({
          success: false,
          error: {
            message: 'Too many form fields.',
            code: 'TOO_MANY_FIELDS',
          },
        })

      default:
        return res.status(400).json({
          success: false,
          error: {
            message: `Upload error: ${error.message}`,
            code: 'UPLOAD_ERROR',
          },
        })
    }
  }

  // Handle custom file filter errors
  if (
    error.message.includes('Invalid') ||
    error.message.includes('Unexpected field')
  ) {
    return res.status(400).json({
      success: false,
      error: {
        message: error.message,
        code: 'INVALID_FILE_TYPE',
      },
    })
  }

  // Generic upload error
  return res.status(500).json({
    success: false,
    error: {
      message: 'File upload failed. Please try again.',
      code: 'UPLOAD_ERROR',
    },
  })
}

export default enhancedUpload
