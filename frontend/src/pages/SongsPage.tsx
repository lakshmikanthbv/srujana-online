import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Song } from '../types'
import SongList from '../components/Music/SongList'
import SearchBar from '../components/Music/SearchBar'
import SearchResults from '../components/Music/SearchResults'

const SongsPage: React.FC = () => {
  const navigate = useNavigate()
  const [isSearchMode, setIsSearchMode] = useState(false)
  const [searchResults, setSearchResults] = useState<Song[]>([])
  const [searchQuery, setSearchQuery] = useState('')

  const handleSongSelect = (song: Song) => {
    // Navigate to song detail page (will be implemented in task 9.3)
    navigate(`/songs/${song._id}`)
  }

  const handleSearchResults = (results: Song[], query: string) => {
    setSearchResults(results)
    setSearchQuery(query)
    setIsSearchMode(true)
  }

  const handleClearSearch = () => {
    setSearchResults([])
    setSearchQuery('')
    setIsSearchMode(false)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
          <h1 className="text-3xl font-bold text-gray-900">Music Library</h1>
        </div>

        {/* Enhanced Search Bar */}
        <SearchBar
          onSearchResults={handleSearchResults}
          onClearSearch={handleClearSearch}
          className="max-w-md"
        />
      </div>

      {/* Content - Either Search Results or Browse Mode */}
      {isSearchMode ? (
        <SearchResults
          results={searchResults}
          query={searchQuery}
          onSongSelect={handleSongSelect}
        />
      ) : (
        <SongList onSongSelect={handleSongSelect} />
      )}
    </div>
  )
}

export default SongsPage
