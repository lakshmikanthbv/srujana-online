import React, { useState, useRef } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { LyricsUpload as LyricsUploadType } from '../../types'
import musicService from '../../services/musicService'
import Button from '../UI/Button'
import Card from '../UI/Card'

interface LyricsUploadProps {
  songTitle?: string // Pre-filled if uploading for specific song
  onUploadComplete: (upload: LyricsUploadType) => void
  onClose?: () => void
  canReplace?: boolean // admin permission for replacement uploads
}

interface UploadFormData {
  songTitle: string
  language: 'english' | 'kannada'
  file: File | null
  isReplacement: boolean
}

const LyricsUpload: React.FC<LyricsUploadProps> = ({
  songTitle = '',
  onUploadComplete,
  onClose,
  canReplace = false,
}) => {
  const { user } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [formData, setFormData] = useState<UploadFormData>({
    songTitle,
    language: 'english',
    file: null,
    isReplacement: false,
  })

  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)

  // File validation
  const validateFile = (file: File): string | null => {
    // Check file type - must be image
    if (!file.type.startsWith('image/')) {
      return 'Please select an image file (JPG, PNG, GIF, etc.)'
    }

    // Check file size - must be under 50KB
    const maxSize = 50 * 1024 // 50KB in bytes
    if (file.size > maxSize) {
      return `File size must be under 50KB. Current size: ${Math.round(file.size / 1024)}KB`
    }

    return null
  }

  const handleFileSelect = (file: File) => {
    const validationError = validateFile(file)
    if (validationError) {
      setError(validationError)
      return
    }

    setError(null)
    setFormData(prev => ({ ...prev, file }))
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleFileSelect(file)
    }
  }

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)

    const file = e.dataTransfer.files?.[0]
    if (file) {
      handleFileSelect(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.file || !formData.songTitle.trim()) {
      setError('Please provide both song title and lyrics file')
      return
    }

    if (!user) {
      setError('You must be logged in to upload lyrics')
      return
    }

    setUploading(true)
    setError(null)

    try {
      const uploadFormData = new FormData()
      uploadFormData.append('file', formData.file)
      uploadFormData.append('songTitle', formData.songTitle.trim())
      uploadFormData.append('language', formData.language)
      if (formData.isReplacement) {
        uploadFormData.append('isReplacement', 'true')
      }

      const result = await musicService.uploadLyrics(uploadFormData)

      // Call success callback
      onUploadComplete(result.upload)

      // Reset form
      setFormData({
        songTitle: songTitle, // Keep original if provided
        language: 'english',
        file: null,
        isReplacement: false,
      })

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const removeFile = () => {
    setFormData(prev => ({ ...prev, file: null }))
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    setError(null)
  }

  return (
    <Card className="max-w-md mx-auto">
      <div className="p-4 sm:p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-gray-900">Upload Lyrics</h3>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Close"
            >
              <svg
                className="w-6 h-6"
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
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Song Title Input */}
          <div>
            <label
              htmlFor="songTitle"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Song Title (English)
            </label>
            <input
              type="text"
              id="songTitle"
              value={formData.songTitle}
              onChange={e =>
                setFormData(prev => ({ ...prev, songTitle: e.target.value }))
              }
              className="w-full px-3 py-3 sm:py-2 text-base sm:text-sm border border-gray-300 rounded-lg sm:rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent touch-manipulation"
              style={{ minHeight: '44px' }}
              placeholder="Enter song title..."
              required
              disabled={!!songTitle} // Disable if pre-filled
            />
          </div>

          {/* Language Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Lyrics Language
            </label>
            <div className="flex space-x-6 sm:space-x-4">
              <label
                className="flex items-center touch-manipulation"
                style={{ minHeight: '44px' }}
              >
                <input
                  type="radio"
                  name="language"
                  value="english"
                  checked={formData.language === 'english'}
                  onChange={e =>
                    setFormData(prev => ({
                      ...prev,
                      language: e.target.value as 'english' | 'kannada',
                    }))
                  }
                  className="mr-3 sm:mr-2 w-5 h-5 sm:w-4 sm:h-4 text-blue-600 focus:ring-blue-500 focus:ring-2"
                />
                <span className="text-base sm:text-sm">English</span>
              </label>
              <label
                className="flex items-center touch-manipulation"
                style={{ minHeight: '44px' }}
              >
                <input
                  type="radio"
                  name="language"
                  value="kannada"
                  checked={formData.language === 'kannada'}
                  onChange={e =>
                    setFormData(prev => ({
                      ...prev,
                      language: e.target.value as 'english' | 'kannada',
                    }))
                  }
                  className="mr-3 sm:mr-2 w-5 h-5 sm:w-4 sm:h-4 text-blue-600 focus:ring-blue-500 focus:ring-2"
                />
                <span className="text-base sm:text-sm">Kannada</span>
              </label>
            </div>
          </div>

          {/* Replacement Option (Admin only) */}
          {canReplace && (
            <div>
              <label className="flex items-center">
                <input
                  type="checkbox"
                  checked={formData.isReplacement}
                  onChange={e =>
                    setFormData(prev => ({
                      ...prev,
                      isReplacement: e.target.checked,
                    }))
                  }
                  className="mr-2"
                />
                <span className="text-sm text-gray-700">
                  Replace existing lyrics (if any)
                </span>
              </label>
            </div>
          )}

          {/* File Upload Area */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Lyrics Image File
            </label>

            {!formData.file ? (
              <div
                className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
                  dragActive
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <svg
                  className="mx-auto h-12 w-12 text-gray-400 mb-4"
                  stroke="currentColor"
                  fill="none"
                  viewBox="0 0 48 48"
                >
                  <path
                    d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <p className="text-gray-600 mb-2">
                  Drag and drop your lyrics image here, or
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Choose File
                </Button>
                <p className="text-xs text-gray-500 mt-2">
                  Image files only, max 50KB
                </p>
              </div>
            ) : (
              <div className="border border-gray-300 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <svg
                      className="h-8 w-8 text-green-500"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {formData.file.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {Math.round(formData.file.size / 1024)}KB
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removeFile}
                    className="text-red-500 hover:text-red-700 transition-colors"
                  >
                    <svg
                      className="h-5 w-5"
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
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-md p-3">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          {/* Submit Button */}
          <div className="flex space-x-3">
            <Button
              type="submit"
              disabled={
                !formData.file || !formData.songTitle.trim() || uploading
              }
              className="flex-1"
            >
              {uploading ? (
                <div className="flex items-center justify-center">
                  <svg
                    className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Uploading...
                </div>
              ) : (
                'Upload Lyrics'
              )}
            </Button>

            {onClose && (
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={uploading}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>

        {/* Upload Info */}
        <div className="mt-4 p-3 bg-blue-50 rounded-md">
          <p className="text-xs text-blue-600">
            {user?.role === 'admin'
              ? 'As an admin, your uploads will be approved automatically.'
              : 'Your upload will be reviewed by an admin before being published.'}
          </p>
        </div>
      </div>
    </Card>
  )
}

export default LyricsUpload
