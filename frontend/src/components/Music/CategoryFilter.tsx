import React, { useEffect, useState } from 'react'
import musicService from '../../services/musicService'

interface CategoryFilterProps {
  selectedCategory: string | null
  onCategoryChange: (category: string | null) => void
  className?: string
}

interface Category {
  value: string | null
  label: string
  count?: number
}

const CategoryFilter: React.FC<CategoryFilterProps> = ({
  selectedCategory,
  onCategoryChange,
  className = '',
}) => {
  const [categories, setCategories] = useState<Category[]>([
    { value: null, label: 'All Categories' },
  ])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const [lastRetryTime, setLastRetryTime] = useState<number>(0)

  const loadCategories = async (isRetry: boolean = false) => {
    try {
      if (!isRetry) {
        setLoading(true)
      }
      setError(null)

      const dynamicCategories = await musicService.getCategories()

      // Handle empty state - if no categories available
      if (!dynamicCategories || dynamicCategories.length === 0) {
        setCategories([{ value: null, label: 'All Categories' }])
        return
      }

      // Sort categories alphabetically and format with counts
      const sortedCategories = [...dynamicCategories].sort((a, b) =>
        a.label.localeCompare(b.label)
      )

      // Add "All Categories" option and format categories
      const formattedCategories: Category[] = [
        { value: null, label: 'All Categories' },
        ...sortedCategories.map(cat => ({
          value: cat.value,
          label:
            cat.count && cat.count > 0
              ? `${cat.label} (${cat.count})`
              : cat.label,
          count: cat.count,
        })),
      ]

      setCategories(formattedCategories)
      setRetryCount(0) // Reset retry count on success
      setLastRetryTime(0) // Reset retry time on success
    } catch (error) {
      console.error('Failed to load categories:', error)

      // Enhanced error handling with specific error messages
      let errorMessage = 'Failed to load categories'

      if (error instanceof Error) {
        if (
          error.message.includes('Network Error') ||
          error.message.includes('fetch')
        ) {
          errorMessage = 'Network error - please check your connection'
        } else if (error.message.includes('timeout')) {
          errorMessage = 'Request timed out - please try again'
        } else if (error.message.includes('500')) {
          errorMessage = 'Server error - please try again later'
        } else if (error.message.includes('404')) {
          errorMessage = 'Categories service unavailable'
        } else {
          errorMessage = error.message || 'Failed to load categories'
        }
      }

      setError(errorMessage)
      setLastRetryTime(Date.now())

      // Fallback to legacy categories on error
      const legacyCategories = musicService.getLegacyCategories()
      const fallbackCategories: Category[] = [
        { value: null, label: 'All Categories' },
        ...legacyCategories.map(cat => ({
          value: cat.value,
          label: `${cat.label} (fallback)`,
          count: 0,
        })),
      ]
      setCategories(fallbackCategories)
    } finally {
      setLoading(false)
    }
  }

  const handleRetry = () => {
    const now = Date.now()
    const timeSinceLastRetry = now - lastRetryTime
    const minRetryInterval = 2000 // 2 seconds minimum between retries

    if (timeSinceLastRetry < minRetryInterval) {
      setError(
        `Please wait ${Math.ceil((minRetryInterval - timeSinceLastRetry) / 1000)} seconds before retrying`
      )
      return
    }

    if (retryCount >= 3) {
      setError('Maximum retry attempts reached. Please refresh the page.')
      return
    }

    setRetryCount(prev => prev + 1)
    setLastRetryTime(now)
    loadCategories(true)
  }

  useEffect(() => {
    loadCategories()
  }, [])

  const getCategoryColor = (
    category: string | null,
    isSelected: boolean
  ): string => {
    if (!isSelected) {
      return 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
    }

    switch (category) {
      case 'Classical':
        return 'bg-blue-500 text-white border-blue-500'
      case 'Folk':
        return 'bg-green-500 text-white border-green-500'
      case 'Devotional':
        return 'bg-purple-500 text-white border-purple-500'
      default:
        return 'bg-gray-800 text-white border-gray-800'
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
        <span className="text-sm text-gray-500">Loading categories...</span>
      </div>
    )
  }

  // Enhanced error state with retry option and better UX
  if (error) {
    const canRetry = retryCount < 3
    const isRateLimited = error.includes('wait') && error.includes('seconds')

    return (
      <div className={`space-y-2 ${className}`}>
        <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
          <svg
            className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0"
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
            <p className="text-sm text-red-700 font-medium">
              Category Loading Error
            </p>
            <p className="text-sm text-red-600 mt-1">{error}</p>
            {retryCount > 0 && (
              <p className="text-xs text-red-500 mt-1">
                Attempt {retryCount} of 3 - Using fallback categories
              </p>
            )}
          </div>
        </div>

        {canRetry && (
          <div className="flex justify-end">
            <button
              onClick={handleRetry}
              disabled={isRateLimited}
              className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1"
            >
              <svg
                className="w-3 h-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              {isRateLimited ? 'Please wait...' : 'Retry'}
            </button>
          </div>
        )}

        {!canRetry && (
          <div className="flex justify-end">
            <button
              onClick={() => window.location.reload()}
              className="px-3 py-1 text-sm bg-gray-600 text-white rounded hover:bg-gray-700 transition-colors flex items-center gap-1"
            >
              <svg
                className="w-3 h-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              Refresh Page
            </button>
          </div>
        )}
      </div>
    )
  }

  // Empty state - show message if no categories available
  if (categories.length <= 1) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <span className="text-sm text-gray-500">No categories available</span>
        <button
          onClick={handleRetry}
          className="text-sm text-blue-600 hover:text-blue-800 underline focus:outline-none"
        >
          Refresh
        </button>
      </div>
    )
  }

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {categories.map(category => {
        const isSelected = selectedCategory === category.value
        return (
          <button
            key={category.value || 'all'}
            onClick={() => onCategoryChange(category.value)}
            className={`
              px-4 py-2 rounded-full text-sm font-medium border transition-colors duration-200
              ${getCategoryColor(category.value, isSelected)}
              focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500
              disabled:opacity-50 disabled:cursor-not-allowed
            `}
            disabled={loading}
          >
            {category.label}
          </button>
        )
      })}
    </div>
  )
}

export default CategoryFilter
