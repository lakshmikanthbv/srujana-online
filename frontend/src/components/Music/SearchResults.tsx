import React from 'react'
import { Song } from '../../types'
import Grid from '../UI/Grid'

interface SearchResultsProps {
  results: Song[]
  query: string
  onSongSelect: (song: Song) => void
  loading?: boolean
  className?: string
}

const SearchResults: React.FC<SearchResultsProps> = ({
  results,
  query,
  onSongSelect,
  loading = false,
  className = '',
}) => {
  // Highlight matching text in search results
  const highlightText = (
    text: string,
    searchQuery: string
  ): React.ReactNode => {
    if (!searchQuery.trim()) return text

    const regex = new RegExp(
      `(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`,
      'gi'
    )
    const parts = text.split(regex)

    return parts.map((part, index) =>
      regex.test(part) ? (
        <mark
          key={index}
          className="bg-yellow-200 text-yellow-900 px-1 rounded"
        >
          {part}
        </mark>
      ) : (
        part
      )
    )
  }

  // Enhanced SongCard with search highlighting
  const SearchHighlightedSongCard: React.FC<{ song: Song }> = ({ song }) => {
    return (
      <div
        className="cursor-pointer transition-shadow duration-200"
        onClick={() => onSongSelect(song)}
      >
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md">
          <div className="space-y-3">
            {/* Header with title and category */}
            <div className="flex justify-between items-start gap-2">
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-gray-900 truncate">
                  {highlightText(song.title, query)}
                </h3>
                {song.titleKannada && (
                  <p className="text-sm text-gray-600 truncate">
                    {highlightText(song.titleKannada, query)}
                  </p>
                )}
              </div>
              <span
                className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(song.category)}`}
              >
                {song.category}
              </span>
            </div>

            {/* Artist with highlighting */}
            <p className="text-sm text-gray-600 truncate">
              by {highlightText(song.artist, query)}
            </p>

            {/* Content indicators and duration */}
            <div className="flex justify-between items-center text-xs text-gray-500">
              <div className="flex gap-2">
                {song.audioUrl && (
                  <span className="flex items-center gap-1">
                    <svg
                      className="w-3 h-3"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM15.657 6.343a1 1 0 011.414 0A9.972 9.972 0 0119 12a9.972 9.972 0 01-1.929 5.657 1 1 0 11-1.414-1.414A7.971 7.971 0 0017 12a7.971 7.971 0 00-1.343-4.243 1 1 0 010-1.414z"
                        clipRule="evenodd"
                      />
                    </svg>
                    Audio
                  </span>
                )}
                {(song.lyricsImages.english || song.lyricsImages.kannada) && (
                  <span className="flex items-center gap-1">
                    <svg
                      className="w-3 h-3"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path
                        fillRule="evenodd"
                        d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z"
                        clipRule="evenodd"
                      />
                    </svg>
                    Lyrics
                  </span>
                )}
              </div>
              <span>{formatDuration(song.duration)}</span>
            </div>

            {/* Lyrics preview with highlighting */}
            {song.lyrics && (
              <p className="text-xs text-gray-500 line-clamp-2">
                {highlightText(song.lyrics.substring(0, 150), query)}...
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  const getCategoryColor = (category: string): string => {
    switch (category) {
      case 'Classical':
        return 'bg-blue-100 text-blue-800'
      case 'Folk':
        return 'bg-green-100 text-green-800'
      case 'Devotional':
        return 'bg-purple-100 text-purple-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const formatDuration = (seconds?: number): string => {
    if (!seconds) return 'N/A'
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  if (loading) {
    return (
      <div className={`flex justify-center items-center py-12 ${className}`}>
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        <span className="ml-3 text-gray-600">Searching...</span>
      </div>
    )
  }

  if (results.length === 0) {
    return (
      <div className={`text-center py-12 ${className}`}>
        <div className="text-gray-400 mb-4">
          <svg
            className="w-16 h-16 mx-auto"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">
          No Results Found
        </h3>
        <p className="text-gray-600">
          No songs, artists, or lyrics match your search for "{query}"
        </p>
        <p className="text-sm text-gray-500 mt-2">
          Try different keywords or browse by category
        </p>
      </div>
    )
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Results Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold text-gray-900">
          Search Results for "{query}"
        </h2>
        <span className="text-sm text-gray-600">
          {results.length} result{results.length !== 1 ? 's' : ''} found
        </span>
      </div>

      {/* Results Grid */}
      <Grid className="gap-4">
        {results.map(song => (
          <SearchHighlightedSongCard key={song._id} song={song} />
        ))}
      </Grid>
    </div>
  )
}

export default SearchResults
