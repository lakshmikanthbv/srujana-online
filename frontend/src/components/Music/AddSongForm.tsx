import React, { useEffect, useState } from 'react'
import FileUpload, { UploadProgress } from './FileUpload'
import YouTubeInput, { YouTubeValidationResult } from './YouTubeInput'

interface AddSongFormData {
  title: string
  category: string
  description: string
  tags: string[]
  lastUpdatedDate: Date
  // File content
  songFile?: File
  lyricsFile?: File
  thumbnailFile?: File
  // YouTube content
  youtubeUrl?: string
  youtubeMetadata?: any
}

interface AddSongFormProps {
  initialData?: Partial<AddSongFormData>
  onSubmit: (data: AddSongFormData) => Promise<void>
  onCancel: () => void
  isEditing?: boolean
}

interface ValidationErrors {
  title?: string
  category?: string
  description?: string
  tags?: string
  content?: string
  songFile?: string
  lyricsFile?: string
  thumbnailFile?: string
  youtubeUrl?: string
  general?: string
}

interface LoadingStates {
  form: boolean
  songFile: boolean
  lyricsFile: boolean
  thumbnailFile: boolean
  youtubeValidation: boolean
}

interface RetryState {
  count: number
  lastError?: string
  canRetry: boolean
}

const CATEGORY_OPTIONS = [
  'Bhava Geete',
  'Janapada Geete',
  'Devara Naama',
  'Tatva Geete',
  'Desha Bhakti Geete',
  'Others',
]

const AddSongForm: React.FC<AddSongFormProps> = ({
  initialData,
  onSubmit,
  onCancel,
  isEditing = false,
}) => {
  const [formData, setFormData] = useState<AddSongFormData>({
    title: initialData?.title || '',
    category: initialData?.category || '',
    description: initialData?.description || '',
    tags: initialData?.tags || [],
    lastUpdatedDate: initialData?.lastUpdatedDate || new Date(),
    songFile: initialData?.songFile,
    lyricsFile: initialData?.lyricsFile,
    thumbnailFile: initialData?.thumbnailFile,
    youtubeUrl: initialData?.youtubeUrl || '',
    youtubeMetadata: initialData?.youtubeMetadata,
  })

  const [tagsInput, setTagsInput] = useState<string>(
    initialData?.tags?.join(', ') || ''
  )

  // File upload states
  const [uploadProgress, setUploadProgress] = useState<{
    songFile?: UploadProgress
    lyricsFile?: UploadProgress
    thumbnailFile?: UploadProgress
  }>({})

  // YouTube validation state
  const [youtubeValidation, setYoutubeValidation] =
    useState<YouTubeValidationResult | null>(null)

  const [errors, setErrors] = useState<ValidationErrors>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [loadingStates, setLoadingStates] = useState<LoadingStates>({
    form: false,
    songFile: false,
    lyricsFile: false,
    thumbnailFile: false,
    youtubeValidation: false,
  })
  const [retryState, setRetryState] = useState<RetryState>({
    count: 0,
    canRetry: true,
  })
  const [successMessage, setSuccessMessage] = useState<string>('')

  // Update last updated date whenever form data changes
  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      lastUpdatedDate: new Date(),
    }))
  }, [formData.title, formData.category, formData.description, tagsInput])

  const validateField = (
    name: keyof ValidationErrors,
    value: string
  ): string | undefined => {
    switch (name) {
      case 'title':
        if (!value.trim()) return 'Title is required'
        if (value.trim().length < 2)
          return 'Title must be at least 2 characters'
        if (value.trim().length > 100)
          return 'Title must be less than 100 characters'
        return undefined

      case 'category':
        if (!value) return 'Category is required'
        if (!CATEGORY_OPTIONS.includes(value))
          return 'Please select a valid category'
        return undefined

      case 'description':
        if (value && value.length > 500)
          return 'Description must be less than 500 characters'
        return undefined

      case 'tags':
        if (value) {
          const tags = value
            .split(',')
            .map(tag => tag.trim())
            .filter(tag => tag)
          if (tags.length > 10) return 'Maximum 10 tags allowed'
          const invalidTags = tags.filter(tag => tag.length > 30)
          if (invalidTags.length > 0)
            return 'Each tag must be less than 30 characters'
        }
        return undefined

      default:
        return undefined
    }
  }

  // Enhanced content validation with detailed error messages
  const validateContentRequirements = (): string | undefined => {
    const hasSongFile = !!formData.songFile
    const hasLyricsFile = !!formData.lyricsFile
    const hasYouTubeUrl = !!(formData.youtubeUrl && youtubeValidation?.isValid)

    if (!hasSongFile && !hasLyricsFile && !hasYouTubeUrl) {
      return 'At least one content type is required: Song File, Lyrics File, or YouTube URL'
    }

    // Additional validation for YouTube URL if provided
    if (formData.youtubeUrl && !youtubeValidation?.isValid) {
      return 'Please validate the YouTube URL before submitting'
    }

    return undefined
  }

  // Enhanced error handling with retry functionality
  const handleError = (error: any, context: string) => {
    console.error(`Error in ${context}:`, error)

    let errorMessage = 'An unexpected error occurred. Please try again.'

    if (error?.response?.data?.error?.message) {
      errorMessage = error.response.data.error.message
    } else if (error?.message) {
      errorMessage = error.message
    }

    // Update retry state
    setRetryState(prev => ({
      count: prev.count + 1,
      lastError: errorMessage,
      canRetry: prev.count < 2, // Allow up to 3 attempts
    }))

    return errorMessage
  }

  // Clear success message after delay
  const showSuccessMessage = (message: string) => {
    setSuccessMessage(message)
    setTimeout(() => setSuccessMessage(''), 5000)
  }

  // Reset retry state
  const resetRetryState = () => {
    setRetryState({
      count: 0,
      canRetry: true,
    })
  }

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = e.target

    setFormData(prev => ({
      ...prev,
      [name]: value,
    }))

    // Real-time validation
    const error = validateField(name as keyof ValidationErrors, value)
    setErrors(prev => ({
      ...prev,
      [name]: error,
    }))
  }

  const handleTagsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setTagsInput(value)

    // Parse tags and update form data
    const tags = value
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag)
    setFormData(prev => ({
      ...prev,
      tags,
    }))

    // Real-time validation for tags
    const error = validateField('tags', value)
    setErrors(prev => ({
      ...prev,
      tags: error,
    }))
  }

  // Enhanced file handling functions with loading states and error handling
  const handleFileSelect =
    (type: 'songFile' | 'lyricsFile' | 'thumbnailFile') => (file: File) => {
      // Set loading state
      setLoadingStates(prev => ({
        ...prev,
        [type]: true,
      }))

      try {
        // Client-side file validation
        const validationResult = validateFileClient(file, type)

        if (!validationResult.isValid) {
          setErrors(prev => ({
            ...prev,
            [type]: validationResult.errors.join(', '),
          }))
          setLoadingStates(prev => ({
            ...prev,
            [type]: false,
          }))
          return
        }

        setFormData(prev => ({
          ...prev,
          [type]: file,
        }))

        // Clear any previous errors for this file type
        setErrors(prev => ({
          ...prev,
          [type]: undefined,
          content: undefined,
          general: undefined,
        }))

        // Show success message
        showSuccessMessage(
          `${type === 'songFile' ? 'Song file' : type === 'lyricsFile' ? 'Lyrics file' : 'Thumbnail'} selected successfully`
        )

        // Reset retry state on successful file selection
        resetRetryState()
      } catch (error) {
        const errorMessage = handleError(error, `file selection for ${type}`)
        setErrors(prev => ({
          ...prev,
          [type]: errorMessage,
        }))
      } finally {
        setLoadingStates(prev => ({
          ...prev,
          [type]: false,
        }))
      }
    }

  const handleFileRemove =
    (type: 'songFile' | 'lyricsFile' | 'thumbnailFile') => () => {
      setFormData(prev => ({
        ...prev,
        [type]: undefined,
      }))

      // Clear upload progress for this file
      setUploadProgress(prev => ({
        ...prev,
        [type]: undefined,
      }))

      // Clear errors for this file type
      setErrors(prev => ({
        ...prev,
        [type]: undefined,
      }))

      showSuccessMessage(
        `${type === 'songFile' ? 'Song file' : type === 'lyricsFile' ? 'Lyrics file' : 'Thumbnail'} removed`
      )
    }

  const handleUploadProgress =
    (type: 'songFile' | 'lyricsFile' | 'thumbnailFile') =>
    (progress: UploadProgress) => {
      setUploadProgress(prev => ({
        ...prev,
        [type]: progress,
      }))

      // Handle upload errors
      if (progress.status === 'error') {
        const errorMessage = progress.error || 'Upload failed'
        setErrors(prev => ({
          ...prev,
          [type]: errorMessage,
        }))
        handleError(new Error(errorMessage), `file upload for ${type}`)
      }

      // Handle successful uploads
      if (progress.status === 'completed') {
        showSuccessMessage(
          `${type === 'songFile' ? 'Song file' : type === 'lyricsFile' ? 'Lyrics file' : 'Thumbnail'} uploaded successfully`
        )
        resetRetryState()
      }
    }

  // Client-side file validation
  const validateFileClient = (
    file: File,
    type: 'songFile' | 'lyricsFile' | 'thumbnailFile'
  ) => {
    const fileConfigs = {
      songFile: {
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
      },
      lyricsFile: {
        maxSize: 10 * 1024 * 1024, // 10MB
        allowedTypes: [
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
          'image/gif',
        ],
        allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
      },
      thumbnailFile: {
        maxSize: 5 * 1024 * 1024, // 5MB
        allowedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
        allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
      },
    }

    const config = fileConfigs[type]
    const errors: string[] = []

    // Check file size
    if (file.size > config.maxSize) {
      const maxSizeMB = Math.round(config.maxSize / (1024 * 1024))
      const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100
      errors.push(
        `File size must be under ${maxSizeMB}MB. Current size: ${fileSizeMB}MB`
      )
    }

    // Check MIME type
    if (!config.allowedTypes.includes(file.type)) {
      errors.push(
        `Invalid file format. Allowed formats: ${config.allowedExtensions.join(', ')}`
      )
    }

    // Check file extension
    const fileExtension = file.name
      .toLowerCase()
      .substring(file.name.lastIndexOf('.'))
    if (!config.allowedExtensions.includes(fileExtension)) {
      errors.push(
        `Invalid file extension. Allowed extensions: ${config.allowedExtensions.join(', ')}`
      )
    }

    return {
      isValid: errors.length === 0,
      errors,
    }
  }

  // Enhanced YouTube handling functions with loading states and error handling
  const handleYouTubeUrlChange = (url: string) => {
    setFormData(prev => ({
      ...prev,
      youtubeUrl: url,
    }))

    // Clear validation if URL is cleared
    if (!url.trim()) {
      setYoutubeValidation(null)
      setFormData(prev => ({
        ...prev,
        youtubeMetadata: undefined,
      }))
    }

    // Clear errors
    setErrors(prev => ({
      ...prev,
      youtubeUrl: undefined,
      content: undefined,
      general: undefined,
    }))
  }

  const handleYouTubeValidation = (result: YouTubeValidationResult) => {
    setLoadingStates(prev => ({
      ...prev,
      youtubeValidation: true,
    }))

    try {
      setYoutubeValidation(result)

      if (result.isValid && result.metadata) {
        setFormData(prev => ({
          ...prev,
          youtubeMetadata: result.metadata,
        }))

        showSuccessMessage('YouTube URL validated successfully')
        resetRetryState()

        // Clear errors
        setErrors(prev => ({
          ...prev,
          youtubeUrl: undefined,
          content: undefined,
        }))
      } else {
        setFormData(prev => ({
          ...prev,
          youtubeMetadata: undefined,
        }))

        if (result.error) {
          setErrors(prev => ({
            ...prev,
            youtubeUrl: result.error,
          }))
          handleError(new Error(result.error), 'YouTube URL validation')
        }
      }
    } catch (error) {
      const errorMessage = handleError(error, 'YouTube URL validation')
      setErrors(prev => ({
        ...prev,
        youtubeUrl: errorMessage,
      }))
    } finally {
      setLoadingStates(prev => ({
        ...prev,
        youtubeValidation: false,
      }))
    }
  }

  const handleYouTubeClear = () => {
    setFormData(prev => ({
      ...prev,
      youtubeUrl: '',
      youtubeMetadata: undefined,
    }))
    setYoutubeValidation(null)
    setErrors(prev => ({
      ...prev,
      youtubeUrl: undefined,
    }))

    showSuccessMessage('YouTube URL cleared')
  }

  // Retry function for failed operations
  const handleRetry = async (operation: 'form' | 'youtube') => {
    if (!retryState.canRetry) {
      setErrors(prev => ({
        ...prev,
        general:
          'Maximum retry attempts reached. Please refresh the page and try again.',
      }))
      return
    }

    try {
      if (operation === 'youtube' && formData.youtubeUrl) {
        setLoadingStates(prev => ({ ...prev, youtubeValidation: true }))
        // Re-trigger YouTube validation
        const youtubeInput = document.querySelector(
          'input[id="youtube-url"]'
        ) as HTMLInputElement
        if (youtubeInput) {
          const validateButton = youtubeInput.parentElement?.querySelector(
            'button[type="button"]'
          ) as HTMLButtonElement
          if (validateButton && !validateButton.disabled) {
            validateButton.click()
          }
        }
      } else if (operation === 'form') {
        // Re-submit form
        const form = document.querySelector('form') as HTMLFormElement
        if (form) {
          form.requestSubmit()
        }
      }
    } catch (error) {
      handleError(error, `retry ${operation}`)
    }
  }

  const validateForm = (): boolean => {
    const newErrors: ValidationErrors = {}

    newErrors.title = validateField('title', formData.title)
    newErrors.category = validateField('category', formData.category)
    newErrors.description = validateField('description', formData.description)
    newErrors.tags = validateField('tags', tagsInput)
    newErrors.content = validateContentRequirements()

    setErrors(newErrors)

    return !Object.values(newErrors).some(error => error !== undefined)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    console.log('Form submission started')

    // Clear previous general errors
    setErrors(prev => ({
      ...prev,
      general: undefined,
    }))

    const isValid = validateForm()
    console.log('Form validation result:', isValid)
    console.log('Current errors:', errors)
    console.log('Current form data:', formData)

    if (!isValid) {
      console.log('Form validation failed')
      setErrors(prev => ({
        ...prev,
        general: 'Please fix the validation errors before submitting',
      }))
      return
    }

    setIsSubmitting(true)
    setLoadingStates(prev => ({
      ...prev,
      form: true,
    }))

    try {
      await onSubmit(formData)
      showSuccessMessage('Song saved successfully!')
      resetRetryState()
    } catch (error: any) {
      const errorMessage = handleError(error, 'form submission')

      // Handle specific error types
      if (error?.response?.status === 400) {
        // Validation errors from backend
        const backendErrors = error.response.data?.error?.details || []
        const newErrors: ValidationErrors = { ...errors }

        backendErrors.forEach((err: any) => {
          if (err.field && err.message) {
            newErrors[err.field as keyof ValidationErrors] = err.message
          }
        })

        setErrors(newErrors)
      } else if (error?.response?.status === 413) {
        setErrors(prev => ({
          ...prev,
          general:
            'File size too large. Please reduce file sizes and try again.',
        }))
      } else if (error?.response?.status >= 500) {
        setErrors(prev => ({
          ...prev,
          general: 'Server error occurred. Please try again in a few moments.',
        }))
      } else if (error?.code === 'NETWORK_ERROR' || !error?.response) {
        setErrors(prev => ({
          ...prev,
          general: 'Network error. Please check your connection and try again.',
        }))
      } else {
        setErrors(prev => ({
          ...prev,
          general: errorMessage,
        }))
      }
    } finally {
      setIsSubmitting(false)
      setLoadingStates(prev => ({
        ...prev,
        form: false,
      }))
    }
  }

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return (
    <div className="bg-white rounded-lg shadow-sm max-w-4xl w-full max-h-[90vh] overflow-y-auto">
      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 pb-4">
          <h3 className="text-xl font-semibold text-gray-900">
            {isEditing ? 'Edit Song' : 'Add New Song'}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600 transition-colors"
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
        </div>

        {/* Success Message */}
        {successMessage && (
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
            {successMessage}
          </div>
        )}

        {/* General Error Message with Retry */}
        {errors.general && (
          <div className="space-y-3">
            <div className="flex items-start text-sm text-red-600 bg-red-50 p-3 rounded border border-red-200">
              <svg
                className="w-4 h-4 mr-2 mt-0.5 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              <div className="flex-1">
                <div>{errors.general}</div>
                {retryState.canRetry && retryState.count > 0 && (
                  <div className="mt-2 text-xs text-red-500">
                    Attempt {retryState.count + 1} of 3
                  </div>
                )}
              </div>
            </div>

            {retryState.canRetry && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRetry('form')}
                  disabled={loadingStates.form}
                  className="px-3 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1"
                >
                  {loadingStates.form && (
                    <div className="animate-spin rounded-full h-3 w-3 border-b border-red-700"></div>
                  )}
                  Try Again
                </button>
              </div>
            )}
          </div>
        )}

        {/* Form Loading Indicator */}
        {loadingStates.form && (
          <div className="flex items-center justify-center text-sm text-blue-600 bg-blue-50 p-3 rounded border border-blue-200">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-2"></div>
            Processing your request...
          </div>
        )}

        {/* Basic Information Section */}
        <div className="space-y-6">
          <div>
            <h4 className="text-lg font-medium text-gray-900 mb-4">
              Basic Information
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Title Field */}
              <div>
                <label
                  htmlFor="title"
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="title"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors ${
                    errors.title
                      ? 'border-red-300 bg-red-50'
                      : 'border-gray-300'
                  }`}
                  placeholder="Enter song title"
                />
                {errors.title && (
                  <p className="mt-1 text-sm text-red-600 flex items-center">
                    <svg
                      className="w-4 h-4 mr-1"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                        clipRule="evenodd"
                      />
                    </svg>
                    {errors.title}
                  </p>
                )}
              </div>

              {/* Category Field */}
              <div>
                <label
                  htmlFor="category"
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                  className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors ${
                    errors.category
                      ? 'border-red-300 bg-red-50'
                      : 'border-gray-300'
                  }`}
                >
                  <option value="">Select a category</option>
                  {CATEGORY_OPTIONS.map(category => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="mt-1 text-sm text-red-600 flex items-center">
                    <svg
                      className="w-4 h-4 mr-1"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                        clipRule="evenodd"
                      />
                    </svg>
                    {errors.category}
                  </p>
                )}
              </div>
            </div>

            {/* Description Field */}
            <div className="mt-6">
              <label
                htmlFor="description"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Description
              </label>
              <textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleInputChange}
                rows={3}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none transition-colors ${
                  errors.description
                    ? 'border-red-300 bg-red-50'
                    : 'border-gray-300'
                }`}
                placeholder="Enter song description (optional)"
              />
              {errors.description && (
                <p className="mt-1 text-sm text-red-600 flex items-center">
                  <svg
                    className="w-4 h-4 mr-1"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  {errors.description}
                </p>
              )}
            </div>

            {/* Tags Field */}
            <div className="mt-6">
              <label
                htmlFor="tags"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                Tags
              </label>
              <input
                type="text"
                id="tags"
                value={tagsInput}
                onChange={handleTagsChange}
                className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors ${
                  errors.tags ? 'border-red-300 bg-red-50' : 'border-gray-300'
                }`}
                placeholder="Enter tags separated by commas (e.g., classical, devotional, popular)"
              />
              <p className="mt-1 text-sm text-gray-500">
                Separate multiple tags with commas. Maximum 10 tags allowed.
              </p>
              {errors.tags && (
                <p className="mt-1 text-sm text-red-600 flex items-center">
                  <svg
                    className="w-4 h-4 mr-1"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  {errors.tags}
                </p>
              )}

              {/* Display parsed tags */}
              {formData.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {formData.tags.map((tag, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Content Section */}
        <div className="space-y-6 border-t border-gray-200 pt-6">
          <div>
            <h4 className="text-lg font-medium text-gray-900 mb-2">Content</h4>
            <p className="text-sm text-gray-600 mb-6">
              At least one content type is required: Song File, Lyrics File, or
              YouTube URL
            </p>

            {/* Content Requirement Error */}
            {errors.content && (
              <div
                role="alert"
                className="mb-6 flex items-center text-sm text-red-600 bg-red-50 p-3 rounded border border-red-200"
              >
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
                {errors.content}
              </div>
            )}

            <div className="space-y-8">
              {/* Song File Upload */}
              <FileUpload
                type="song"
                onFileSelect={handleFileSelect('songFile')}
                onFileRemove={handleFileRemove('songFile')}
                onUploadProgress={handleUploadProgress('songFile')}
                selectedFile={formData.songFile}
                uploadProgress={uploadProgress.songFile}
                error={errors.songFile}
                disabled={isSubmitting || loadingStates.songFile}
              />

              {/* YouTube URL Input */}
              <YouTubeInput
                value={formData.youtubeUrl}
                onChange={handleYouTubeUrlChange}
                onValidate={handleYouTubeValidation}
                onClear={handleYouTubeClear}
                disabled={isSubmitting || loadingStates.youtubeValidation}
              />

              {/* YouTube Retry Option */}
              {errors.youtubeUrl &&
                retryState.canRetry &&
                retryState.count > 0 && (
                  <div className="flex justify-end mt-2">
                    <button
                      type="button"
                      onClick={() => handleRetry('youtube')}
                      disabled={loadingStates.youtubeValidation}
                      className="px-3 py-1 text-sm bg-red-100 text-red-700 rounded hover:bg-red-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1"
                    >
                      {loadingStates.youtubeValidation && (
                        <div className="animate-spin rounded-full h-3 w-3 border-b border-red-700"></div>
                      )}
                      Retry Validation
                    </button>
                  </div>
                )}

              {/* Lyrics File Upload */}
              <FileUpload
                type="lyrics"
                onFileSelect={handleFileSelect('lyricsFile')}
                onFileRemove={handleFileRemove('lyricsFile')}
                onUploadProgress={handleUploadProgress('lyricsFile')}
                selectedFile={formData.lyricsFile}
                uploadProgress={uploadProgress.lyricsFile}
                error={errors.lyricsFile}
                disabled={isSubmitting || loadingStates.lyricsFile}
              />
            </div>
          </div>
        </div>

        {/* Optional Content Section */}
        <div className="space-y-6 border-t border-gray-200 pt-6">
          <div>
            <h4 className="text-lg font-medium text-gray-900 mb-2">Optional</h4>
            <p className="text-sm text-gray-600 mb-6">
              Additional content to enhance the song presentation
            </p>

            {/* Thumbnail Upload */}
            <FileUpload
              type="thumbnail"
              onFileSelect={handleFileSelect('thumbnailFile')}
              onFileRemove={handleFileRemove('thumbnailFile')}
              onUploadProgress={handleUploadProgress('thumbnailFile')}
              selectedFile={formData.thumbnailFile}
              uploadProgress={uploadProgress.thumbnailFile}
              error={errors.thumbnailFile}
              disabled={isSubmitting || loadingStates.thumbnailFile}
            />
          </div>
        </div>

        {/* Last Updated Date Display */}
        <div className="border-t border-gray-200 pt-4">
          <div className="flex items-center text-sm text-gray-600">
            <svg
              className="w-4 h-4 mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            Last Updated: {formatDate(formData.lastUpdatedDate)}
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              isSubmitting ||
              loadingStates.form ||
              loadingStates.songFile ||
              loadingStates.lyricsFile ||
              loadingStates.thumbnailFile ||
              !!(errors.title || errors.category || errors.description || errors.content || errors.general)
            }
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            {(isSubmitting || loadingStates.form) && (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
            )}
            {isSubmitting || loadingStates.form
              ? 'Processing...'
              : isEditing
                ? 'Update Song'
                : 'Save Song'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default AddSongForm
