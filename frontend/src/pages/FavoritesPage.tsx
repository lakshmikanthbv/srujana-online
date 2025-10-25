import React, { useMemo } from 'react'
import { useMusic, useAuth } from '../contexts'
import { SongCard } from '../components/Music'
import { useNavigate } from 'react-router-dom'

const FavoritesPage: React.FC = () => {
  const { user } = useAuth()
  const { songs, favorites, loading } = useMusic()
  const navigate = useNavigate()

  // Get favorite songs from the songs list
  const favoriteSongs = useMemo(() => {
    return songs.filter(song => favorites.includes(song._id))
  }, [songs, favorites])

  const handleSongSelect = (song: any) => {
    navigate(`/songs/${song._id}`)
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">My Favorites</h1>

        <div className="bg-white rounded-lg shadow-sm p-8 text-center">
          <div className="mb-4">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-700 mb-4">
            Login Required
          </h2>
          <p className="text-gray-600 mb-6">
            Please log in to view and manage your favorite songs.
          </p>
          <button
            onClick={() => navigate('/login')}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Go to Login
          </button>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">My Favorites</h1>

        <div className="bg-white rounded-lg shadow-sm p-8 text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading your favorites...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">My Favorites</h1>
        <div className="text-sm text-gray-500">
          {favoriteSongs.length} {favoriteSongs.length === 1 ? 'song' : 'songs'}
        </div>
      </div>

      {favoriteSongs.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm p-8 text-center">
          <div className="mb-4">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-700 mb-4">
            No Favorites Yet
          </h2>
          <p className="text-gray-600 mb-6">
            Start exploring songs and add them to your favorites by clicking the
            heart icon.
          </p>
          <button
            onClick={() => navigate('/songs')}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Browse Songs
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {favoriteSongs.map(song => (
            <SongCard
              key={song._id}
              song={song}
              onSongSelect={handleSongSelect}
              showCategory={true}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default FavoritesPage
