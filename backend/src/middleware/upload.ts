import { Request } from 'express'
import multer from 'multer'

// Configure multer for memory storage (files will be uploaded to S3)
const storage = multer.memoryStorage()

// File filter for lyrics uploads (legacy)
const lyricsFileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  // Allow only image files
  const allowedMimeTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
  ]

  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new Error('Only image files (JPEG, PNG, GIF, WebP) are allowed'))
  }
}

// File filter for song uploads (multiple file types)
const songFileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimeTypes = {
    songFile: [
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
    lyricsFile: [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ],
    thumbnailFile: [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ],
  }

  const fieldName = file.fieldname as keyof typeof allowedMimeTypes
  const allowedTypes = allowedMimeTypes[fieldName]

  if (allowedTypes && allowedTypes.includes(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new Error(`Invalid file type for ${fieldName}. Check allowed formats.`))
  }
}

// Configure multer for lyrics uploads (legacy)
const lyricsUpload = multer({
  storage,
  fileFilter: lyricsFileFilter,
  limits: {
    fileSize: 50 * 1024, // 50KB limit
    files: 1, // Only one file at a time
  },
})

// Configure multer for song uploads (multiple files)
const songUpload = multer({
  storage,
  fileFilter: songFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per file
    files: 3, // Maximum 3 files (song, lyrics, thumbnail)
  },
})

// Middleware for single file upload (legacy)
export const uploadSingle: any = lyricsUpload.single('lyricsFile')

// Middleware for multiple file upload
export const uploadMultiple: any = songUpload.fields([
  { name: 'songFile', maxCount: 1 },
  { name: 'lyricsFile', maxCount: 1 },
  { name: 'thumbnailFile', maxCount: 1 },
])

// Error handler for multer errors
export const handleUploadError = (
  error: any,
  _req: Request,
  res: any,
  _next: any
) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: {
          message: 'File size too large. Maximum size is 10MB per file.',
          code: 'FILE_TOO_LARGE',
        },
      })
    }

    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Too many files. Maximum 3 files allowed (song, lyrics, thumbnail).',
          code: 'TOO_MANY_FILES',
        },
      })
    }

    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Unexpected field name. Use "songFile", "lyricsFile", or "thumbnailFile".',
          code: 'UNEXPECTED_FIELD',
        },
      })
    }
  }

  if (error.message.includes('Invalid file type')) {
    return res.status(400).json({
      success: false,
      error: {
        message: error.message,
        code: 'INVALID_FILE_TYPE',
      },
    })
  }

  // Generic upload error
  return res.status(400).json({
    success: false,
    error: {
      message: 'File upload failed. Please try again.',
      code: 'UPLOAD_ERROR',
    },
  })
}

export default lyricsUpload
