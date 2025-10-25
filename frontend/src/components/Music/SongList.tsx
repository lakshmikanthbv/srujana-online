import React, { useEffect, useState } from 'react'
import musicService from '../../services/musicService'
import { Song } from '../../types'
import Grid from '../UI/Grid'
import CategoryFilter from './CategoryFilter'
import SongCard from './SongCard'

interface SongListProps {
  onSongSelect: (song: Song) => void
  searchQuery?: string
  className?: string
}

const SongList: React.FC<SongListProps> = ({
  onSongSelect,
  searchQuery = '',
  className = '',
}) => {
  const [songs, setSongs] = useState<Song[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [totalSongs, setTotalSongs] = useState(0)

  const SONGS_PER_PAGE = 12

  // Load songs based on current filters
  const loadSongs = async (resetList = false) => {
    try {
      setLoading(true)
      setError(null)

      const currentPage = resetList ? 1 : page
      const response = await musicService.getSongs({
        category: selectedCategory || undefined,
        search: searchQuery || undefined,
        page: currentPage,
        limit: SONGS_PER_PAGE,
      })

      if (resetList) {
        setSongs(response.songs)
        setPage(1)
      } else {
        setSongs(prev => [...prev, ...response.songs])
      }

      setTotalSongs(response.total)
      setHasMore(
        response.songs.length === SONGS_PER_PAGE &&
          songs.length + response.songs.length < response.total
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load songs')
    } finally {
      setLoading(false)
    }
  }

  // Load more songs for pagination
  const loadMore = () => {
    if (!loading && hasMore) {
      setPage(prev => prev + 1)
    }
  }

  // Effect for initial load and filter changes
  useEffect(() => {
    loadSongs(true)
  }, [selectedCategory, searchQuery])

  // Effect for pagination
  useEffect(() => {
    if (page > 1) {
      loadSongs(false)
    }
  }, [page])

  const handleCategoryChange = (category: string | null) => {
    setSelectedCategory(category)
    setPage(1)
    setSongs([])
  }

  if (loading && songs.length === 0) {
    return (
      <div className={`space-y-6 ${className}`}>
        <CategoryFilter
          selectedCategory={selectedCategory}
          onCategoryChange={handleCategoryChange}
        />
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          <span className="ml-3 text-gray-600">Loading songs...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={`space-y-6 ${className}`}>
        <CategoryFilter
          selectedCategory={selectedCategory}
          onCategoryChange={handleCategoryChange}
        />
        <div className="text-center py-12">
          <div className="text-red-500 mb-4">
            <svg
              className="w-12 h-12 mx-auto"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            Error Loading Songs
          </h3>
          <p className="text-gray-600 mb-4">{error}</p>
          <button
            onClick={() => loadSongs(true)}
            className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors"
          >
            Try Again
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Category Filter */}
      <CategoryFilter
        selectedCategory={selectedCategory}
        onCategoryChange={handleCategoryChange}
      />

      {/* Results Summary */}
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">
          {searchQuery ? (
            <>
              Showing {songs.length} of {totalSongs} results for "{searchQuery}"
            </>
          ) : (
            <>
              Showing {songs.length} of {totalSongs} songs
              {selectedCategory && ` in ${selectedCategory}`}
            </>
          )}
        </p>
      </div>

      {/* Songs Grid */}
      {songs.length > 0 ? (
        <>
          <Grid className="gap-4">
            {songs.map(song => (
              <SongCard
                key={song._id}
                song={song}
                onSongSelect={onSongSelect}
                showCategory={!selectedCategory}
                allowExpansion={true}
              />
            ))}
          </Grid>

          {/* Load More Button */}
          {hasMore && (
            <div className="text-center pt-6">
              <button
                onClick={loadMore}
                disabled={loading}
                className="px-6 py-3 bg-blue-500 text-white rounded-md hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white inline-block mr-2"></div>
                    Loading...
                  </>
                ) : (
                  'Load More Songs'
                )}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="text-center py-12">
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
                d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No Songs Found
          </h3>
          <p className="text-gray-600">
            {searchQuery ? (
              <>No songs match your search for "{searchQuery}"</>
            ) : selectedCategory ? (
              <>No songs found in the {selectedCategory} category</>
            ) : (
              <>No songs available at the moment</>
            )}
          </p>
        </div>
      )}
    </div>
  )
}

export default SongList
