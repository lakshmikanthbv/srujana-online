import React, { useCallback, useRef, useState } from 'react'

export type FileType = 'song' | 'lyrics' | 'thumbnail'

export interface FileMetadata {
  originalName: string
  size: number
  mimeType: string
  duration?: number
  dimensions?: {
    width: number
    height: number
  }
  uploadedAt: Date
}

export interface UploadProgress {
  file: File
  progress: number
  status: 'uploading' | 'completed' | 'error'
  url?: string
  error?: string
}

interface FileUploadProps {
  type: FileType
  onFileSelect: (file: File) => void
  onFileRemove: () => void
  onUploadProgress?: (progress: UploadProgress) => void
  selectedFile?: File
  uploadProgress?: UploadProgress
  error?: string
  disabled?: boolean
  className?: string
}

const FILE_CONFIGS = {
  song: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: [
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
    label: 'Song File (Audio/Video)',
    icon: '🎵',
    description:
      'Upload audio or video files (MP3, WAV, M4A, FLAC, MP4, AVI, MOV, WebM) up to 10MB',
  },
  lyrics: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
    label: 'Lyrics Image',
    icon: '📄',
    description:
      'Upload lyrics as image files (JPEG, PNG, WebP, GIF) up to 10MB',
  },
  thumbnail: {
    maxSize: 5 * 1024 * 1024, // 5MB
    allowedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
    label: 'Thumbnail Image',
    icon: '🖼️',
    description: 'Upload thumbnail image (JPEG, PNG, WebP) up to 5MB',
  },
}

const FileUpload: React.FC<FileUploadProps> = ({
  type,
  onFileSelect,
  onFileRemove,
  onUploadProgress: _onUploadProgress,
  selectedFile,
  uploadProgress,
  error,
  disabled = false,
  className = '',
}) => {
  const [isDragOver, setIsDragOver] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const config = FILE_CONFIGS[type]

  // Validate file
  const validateFile = useCallback(
    (file: File): string | null => {
      // Check file size
      if (file.size > config.maxSize) {
        const maxSizeMB = Math.round(config.maxSize / (1024 * 1024))
        const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100
        return `File size must be under ${maxSizeMB}MB. Current size: ${fileSizeMB}MB`
      }

      // Check MIME type
      if (!config.allowedTypes.includes(file.type)) {
        return `Invalid file format. Allowed formats: ${config.allowedExtensions.join(', ')}`
      }

      // Check file extension
      const fileExtension = file.name
        .toLowerCase()
        .substring(file.name.lastIndexOf('.'))
      if (!config.allowedExtensions.includes(fileExtension)) {
        return `Invalid file extension. Allowed extensions: ${config.allowedExtensions.join(', ')}`
      }

      return null
    },
    [config]
  )

  // Generate preview URL for images
  const generatePreview = useCallback((file: File) => {
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file)
      setPreviewUrl(url)
      return () => URL.revokeObjectURL(url)
    }
    return null
  }, [])

  // Handle file selection
  const handleFileSelect = useCallback(
    (file: File) => {
      const validationError = validateFile(file)
      if (validationError) {
        return
      }

      // Generate preview for images
      const cleanup = generatePreview(file)

      onFileSelect(file)

      // Cleanup previous preview URL
      return cleanup
    },
    [validateFile, generatePreview, onFileSelect]
  )

  // Handle drag events
  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      if (!disabled) {
        setIsDragOver(true)
      }
    },
    [disabled]
  )

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragOver(false)

      if (disabled) return

      const files = Array.from(e.dataTransfer.files)
      if (files.length > 0) {
        handleFileSelect(files[0])
      }
    },
    [disabled, handleFileSelect]
  )

  // Handle file input change
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files
      if (files && files.length > 0) {
        handleFileSelect(files[0])
      }
    },
    [handleFileSelect]
  )

  // Handle click to browse
  const handleBrowseClick = useCallback(() => {
    if (!disabled && fileInputRef.current) {
      fileInputRef.current.click()
    }
  }, [disabled])

  // Handle file removal
  const handleRemoveFile = useCallback(() => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
    onFileRemove()
  }, [previewUrl, onFileRemove])

  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  // Get file info display
  const getFileInfo = (file: File) => {
    const isImage = file.type.startsWith('image/')
    const isAudio = file.type.startsWith('audio/')
    const isVideo = file.type.startsWith('video/')

    return {
      name: file.name,
      size: formatFileSize(file.size),
      type: file.type,
      isImage,
      isAudio,
      isVideo,
    }
  }

  const fileInfo = selectedFile ? getFileInfo(selectedFile) : null

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Upload Area */}
      {!selectedFile && (
        <div
          className={`
            relative border-2 border-dashed rounded-lg p-6 text-center transition-colors
            ${
              isDragOver
                ? 'border-blue-400 bg-blue-50'
                : 'border-gray-300 hover:border-gray-400'
            }
            ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          `}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleBrowseClick}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={config.allowedTypes.join(',')}
            onChange={handleInputChange}
            className="hidden"
            disabled={disabled}
          />

          <div className="space-y-2">
            <div className="text-4xl">{config.icon}</div>
            <div className="text-lg font-medium text-gray-900">
              {config.label}
            </div>
            <div className="text-sm text-gray-500">{config.description}</div>
            <div className="text-sm text-blue-600">
              Drop files here or click to browse
            </div>
          </div>
        </div>
      )}

      {/* File Preview */}
      {selectedFile && fileInfo && (
        <div className="border border-gray-200 rounded-lg p-4 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-3">
                <div className="text-2xl">{config.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">
                    {fileInfo.name}
                  </div>
                  <div className="text-sm text-gray-500">
                    {fileInfo.size} • {fileInfo.type}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRemoveFile}
              disabled={disabled}
              className="ml-4 text-gray-400 hover:text-red-500 transition-colors disabled:opacity-50"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          {/* Image Preview */}
          {fileInfo.isImage && previewUrl && (
            <div className="mt-4">
              <img
                src={previewUrl}
                alt="Preview"
                className="max-w-full h-48 object-contain rounded border"
              />
            </div>
          )}

          {/* Audio/Video Info */}
          {(fileInfo.isAudio || fileInfo.isVideo) && (
            <div className="mt-4 p-3 bg-gray-50 rounded border">
              <div className="text-sm text-gray-600">
                {fileInfo.isAudio ? '🎵 Audio File' : '🎬 Video File'}
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Preview will be available after upload
              </div>
            </div>
          )}

          {/* Upload Progress */}
          {uploadProgress && (
            <div className="mt-4">
              {uploadProgress.status === 'uploading' && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Uploading...</span>
                    <span className="text-gray-600">
                      {Math.round(uploadProgress.progress)}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${uploadProgress.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadProgress.status === 'completed' && (
                <div className="flex items-center text-sm text-green-600">
                  <svg
                    className="w-4 h-4 mr-2"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Upload completed successfully
                </div>
              )}

              {uploadProgress.status === 'error' && (
                <div className="flex items-center text-sm text-red-600">
                  <svg
                    className="w-4 h-4 mr-2"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Upload failed: {uploadProgress.error}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="flex items-center text-sm text-red-600 bg-red-50 p-3 rounded border border-red-200">
          <svg
            className="w-4 h-4 mr-2 flex-shrink-0"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
              clipRule="evenodd"
            />
          </svg>
          {error}
        </div>
      )}
    </div>
  )
}

export default FileUpload
