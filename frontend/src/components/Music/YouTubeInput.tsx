import React, { useCallback, useEffect, useState } from 'react'

export interface YouTubeMetadata {
  title: string
  thumbnail: string
  duration?: number
  channelName: string
  videoId: string
}

export interface YouTubeValidationResult {
  isValid: boolean
  error?: string
  metadata?: YouTubeMetadata
}

interface YouTubeInputProps {
  value?: string
  onChange: (url: string) => void
  onValidate: (result: YouTubeValidationResult) => void
  onClear: () => void
  disabled?: boolean
  className?: string
}

const YouTubeInput: React.FC<YouTubeInputProps> = ({
  value = '',
  onChange,
  onValidate,
  onClear,
  disabled = false,
  className = '',
}) => {
  const [inputValue, setInputValue] = useState(value)
  const [isValidating, setIsValidating] = useState(false)
  const [validationResult, setValidationResult] =
    useState<YouTubeValidationResult | null>(null)
  const [showPreview, setShowPreview] = useState(false)

  // Update input value when prop changes
  useEffect(() => {
    setInputValue(value)
  }, [value])

  // Validate YouTube URL format
  const validateUrlFormat = useCallback(
    (url: string): { isValid: boolean; videoId?: string; error?: string } => {
      if (!url || typeof url !== 'string') {
        return {
          isValid: false,
          error: 'URL is required',
        }
      }

      // YouTube URL patterns
      const patterns = [
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})(?:&.*)?$/,
        /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
      ]

      for (const pattern of patterns) {
        const match = url.match(pattern)
        if (match && match[1]) {
          return {
            isValid: true,
            videoId: match[1],
          }
        }
      }

      return {
        isValid: false,
        error:
          'Invalid YouTube URL format. Please provide a valid YouTube video URL.',
      }
    },
    []
  )

  // Validate YouTube URL and fetch metadata
  const validateYouTubeUrl = useCallback(
    async (url: string): Promise<YouTubeValidationResult> => {
      // First validate URL format
      const urlValidation = validateUrlFormat(url)
      if (!urlValidation.isValid) {
        return {
          isValid: false,
          error: urlValidation.error,
        }
      }

      const videoId = urlValidation.videoId!

      try {
        // Import apiService dynamically to avoid circular dependencies
        const { default: apiService } = await import(
          '../../services/apiService'
        )

        // Call backend API to validate and get metadata
        const response = await apiService.post('/songs/youtube/validate', {
          url,
        })

        if (response.success && response.data) {
          return {
            isValid: true,
            metadata: (response.data as any)?.metadata || {
              title: 'YouTube Video',
              thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
              channelName: 'Unknown Channel',
              videoId,
            },
          }
        } else {
          return {
            isValid: false,
            error: response.error?.message || 'Failed to validate YouTube URL',
          }
        }
      } catch (error) {
        console.error('YouTube validation error:', error)
        // Fallback to basic validation if API fails
        return {
          isValid: true,
          metadata: {
            title: 'YouTube Video',
            thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
            channelName: 'Unknown Channel',
            videoId,
          },
        }
      }
    },
    [validateUrlFormat]
  )

  // Handle input change
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const newValue = e.target.value
      setInputValue(newValue)
      onChange(newValue)

      // Clear previous validation result
      if (validationResult) {
        setValidationResult(null)
      }
    },
    [onChange, validationResult]
  )

  // Handle validation
  const handleValidate = useCallback(async () => {
    if (!inputValue.trim()) {
      return
    }

    setIsValidating(true)
    try {
      const result = await validateYouTubeUrl(inputValue.trim())
      setValidationResult(result)
      onValidate(result)
    } catch (error) {
      const errorResult: YouTubeValidationResult = {
        isValid: false,
        error: 'Failed to validate YouTube URL',
      }
      setValidationResult(errorResult)
      onValidate(errorResult)
    } finally {
      setIsValidating(false)
    }
  }, [inputValue, validateYouTubeUrl, onValidate])

  // Handle clear
  const handleClear = useCallback(() => {
    setInputValue('')
    setValidationResult(null)
    setShowPreview(false)
    onChange('')
    onClear()
  }, [onChange, onClear])

  // Handle preview toggle
  const handlePreviewToggle = useCallback(() => {
    setShowPreview(!showPreview)
  }, [showPreview])

  // Handle open in new tab
  const handleOpenInNewTab = useCallback(() => {
    if (validationResult?.metadata?.videoId) {
      const url = `https://www.youtube.com/watch?v=${validationResult.metadata.videoId}`
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }, [validationResult])

  // Format duration
  const formatDuration = (seconds?: number): string => {
    if (!seconds || seconds < 0) return ''

    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    } else {
      return `${minutes}:${secs.toString().padStart(2, '0')}`
    }
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Input Section */}
      <div>
        <label
          htmlFor="youtube-url"
          className="block text-sm font-medium text-gray-700 mb-2"
        >
          🎬 YouTube URL
        </label>
        <div className="flex space-x-2">
          <input
            id="youtube-url"
            type="url"
            value={inputValue}
            onChange={handleInputChange}
            disabled={disabled}
            placeholder="https://youtube.com/watch?v=..."
            className={`
              flex-1 px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors
              ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'border-gray-300'}
              ${validationResult?.isValid === false ? 'border-red-300 bg-red-50' : ''}
            `}
          />
          <button
            type="button"
            onClick={handleValidate}
            disabled={disabled || !inputValue.trim() || isValidating}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            {isValidating && (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
            )}
            Validate
          </button>
          {inputValue && (
            <button
              type="button"
              onClick={handleClear}
              disabled={disabled}
              className="px-3 py-2 text-gray-400 hover:text-red-500 transition-colors disabled:opacity-50"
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
          )}
        </div>

        <p className="mt-1 text-sm text-gray-500">
          Enter a valid YouTube video URL to add video content
        </p>
      </div>

      {/* Validation Status */}
      {validationResult && (
        <div className="space-y-3">
          {validationResult.isValid ? (
            <div className="flex items-center text-sm text-green-600 bg-green-50 p-3 rounded border border-green-200">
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
              ✅ Valid YouTube URL detected
            </div>
          ) : (
            <div className="flex items-center text-sm text-red-600 bg-red-50 p-3 rounded border border-red-200">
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
              {validationResult.error}
            </div>
          )}

          {/* Video Metadata Display */}
          {validationResult.isValid && validationResult.metadata && (
            <div className="border border-gray-200 rounded-lg p-4 bg-white">
              <div className="flex items-start space-x-4">
                {/* Thumbnail */}
                <div className="flex-shrink-0">
                  <img
                    src={validationResult.metadata.thumbnail}
                    alt="Video thumbnail"
                    className="w-24 h-18 object-cover rounded border"
                    onError={e => {
                      // Fallback to default YouTube thumbnail
                      const target = e.target as HTMLImageElement
                      target.src = `https://img.youtube.com/vi/${validationResult.metadata?.videoId}/hqdefault.jpg`
                    }}
                  />
                </div>

                {/* Video Info */}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-900 line-clamp-2">
                    {validationResult.metadata.title}
                  </div>
                  <div className="text-sm text-gray-500 mt-1">
                    {validationResult.metadata.channelName}
                    {validationResult.metadata.duration && (
                      <span>
                        {' '}
                        • Duration:{' '}
                        {formatDuration(validationResult.metadata.duration)}
                      </span>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center space-x-3 mt-3">
                    <button
                      type="button"
                      onClick={handleOpenInNewTab}
                      className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 transition-colors"
                    >
                      <svg
                        className="w-4 h-4 mr-1"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                        />
                      </svg>
                      ▶️ Preview in new tab
                    </button>
                  </div>
                </div>
              </div>

              {/* Embed Preview (Optional) */}
              {showPreview && validationResult.metadata.videoId && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="aspect-w-16 aspect-h-9">
                    <iframe
                      src={`https://www.youtube.com/embed/${validationResult.metadata.videoId}`}
                      title="YouTube video preview"
                      style={{ border: 0 }}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-64 rounded"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handlePreviewToggle}
                    className="mt-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
                  >
                    Hide preview
                  </button>
                </div>
              )}

              {!showPreview && validationResult.metadata.videoId && (
                <div className="mt-3 pt-3 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handlePreviewToggle}
                    className="text-sm text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    Show embed preview
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default YouTubeInput
