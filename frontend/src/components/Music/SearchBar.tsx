import React, { useState, useEffect, useRef } from 'react'
import { Song } from '../../types'
import musicService from '../../services/musicService'

interface SearchBarProps {
  onSearchResults: (results: Song[], query: string) => void
  onClearSearch: () => void
  placeholder?: string
  className?: string
}

interface SearchResult {
  song: Song
  matchType: 'title' | 'artist' | 'lyrics'
}

const SearchBar: React.FC<SearchBarProps> = ({
  onSearchResults,
  onClearSearch,
  placeholder = 'Search songs, artists, or lyrics...',
  className = '',
}) => {
  const [query, setQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [suggestions, setSuggestions] = useState<SearchResult[]>([])
  const searchTimeoutRef = useRef<NodeJS.Timeout>()
  const inputRef = useRef<HTMLInputElement>(null)

  // Debounced search function
  const performSearch = async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setSuggestions([])
      setShowSuggestions(false)
      onClearSearch()
      return
    }

    try {
      setIsSearching(true)
      const response = await musicService.searchSongs({
        query: searchQuery,
        includeWithoutAudio: true,
      })

      setSuggestions(response.results)
      setShowSuggestions(true)

      // Also update the main results
      const songs = response.results.map(result => result.song)
      onSearchResults(songs, searchQuery)
    } catch (error) {
      console.error('Search error:', error)
      setSuggestions([])
      setShowSuggestions(false)
    } finally {
      setIsSearching(false)
    }
  }

  // Handle input change with debouncing
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value
    setQuery(newQuery)

    // Clear previous timeout
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current)
    }

    // Set new timeout for debounced search
    searchTimeoutRef.current = setTimeout(() => {
      performSearch(newQuery)
    }, 300) // 300ms debounce
  }

  // Handle form submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current)
    }
    performSearch(query)
    setShowSuggestions(false)
  }

  // Handle suggestion click
  const handleSuggestionClick = (result: SearchResult) => {
    setQuery(result.song.title)
    setShowSuggestions(false)
    onSearchResults([result.song], result.song.title)
  }

  // Handle clear search
  const handleClear = () => {
    setQuery('')
    setSuggestions([])
    setShowSuggestions(false)
    onClearSearch()
    inputRef.current?.focus()
  }

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current)
      }
    }
  }, [])

  const getMatchTypeIcon = (matchType: string) => {
    switch (matchType) {
      case 'title':
        return (
          <svg
            className="w-4 h-4 text-blue-500"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M9 3a1 1 0 012 0v5.5a.5.5 0 001 0V4a1 1 0 112 0v4.5a.5.5 0 001 0V6a1 1 0 112 0v6a7 7 0 11-14 0V9a1 1 0 012 0v2.5a.5.5 0 001 0V4a1 1 0 012 0v4.5a.5.5 0 001 0V3z"
              clipRule="evenodd"
            />
          </svg>
        )
      case 'artist':
        return (
          <svg
            className="w-4 h-4 text-green-500"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
              clipRule="evenodd"
            />
          </svg>
        )
      case 'lyrics':
        return (
          <svg
            className="w-4 h-4 text-purple-500"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z"
              clipRule="evenodd"
            />
          </svg>
        )
      default:
        return null
    }
  }

  return (
    <div className={`relative ${className}`}>
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={handleInputChange}
            placeholder={placeholder}
            className="w-full px-4 py-3 sm:py-2 pl-12 sm:pl-10 pr-12 sm:pr-10 text-base sm:text-sm border border-gray-300 rounded-lg sm:rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent touch-manipulation"
            style={{ minHeight: '44px' }}
          />

          {/* Search Icon */}
          <div className="absolute inset-y-0 left-0 pl-3 sm:pl-3 flex items-center pointer-events-none">
            <svg
              className="w-6 h-6 sm:w-5 sm:h-5 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>

          {/* Loading/Clear Button */}
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
            {isSearching ? (
              <div className="animate-spin rounded-full h-5 w-5 sm:h-4 sm:w-4 border-b-2 border-blue-500"></div>
            ) : query ? (
              <button
                type="button"
                onClick={handleClear}
                className="text-gray-400 hover:text-gray-600 transition-colors touch-manipulation p-1"
                style={{ minHeight: '44px', minWidth: '44px' }}
                aria-label="Clear search"
              >
                <svg
                  className="w-6 h-6 sm:w-5 sm:h-5"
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
            ) : null}
          </div>
        </div>
      </form>

      {/* Search Suggestions Dropdown */}
      {showSuggestions && suggestions.length > 0 && (
        <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto mobile-scroll">
          {suggestions.slice(0, 8).map((result, index) => (
            <button
              key={`${result.song._id}-${index}`}
              onClick={() => handleSuggestionClick(result)}
              className="w-full px-4 py-4 sm:py-3 text-left hover:bg-gray-50 focus:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset border-b border-gray-100 last:border-b-0 touch-manipulation"
              style={{ minHeight: '44px' }}
            >
              <div className="flex items-center gap-3">
                {getMatchTypeIcon(result.matchType)}
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 truncate text-base sm:text-sm">
                    {result.song.title}
                  </p>
                  <p className="text-sm text-gray-600 truncate">
                    by {result.song.artist} • {result.song.category}
                  </p>
                </div>
                <span className="text-xs text-gray-400 capitalize hidden sm:inline">
                  {result.matchType}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* No Results Message */}
      {showSuggestions &&
        suggestions.length === 0 &&
        query.trim() &&
        !isSearching && (
          <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg p-4 text-center text-gray-500">
            No songs found for "{query}"
          </div>
        )}
    </div>
  )
}

export default SearchBar
