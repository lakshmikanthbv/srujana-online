import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AudioPlayer } from '../components/Music/AudioPlayer'
import LyricsViewer from '../components/Music/LyricsViewer'
import Button from '../components/UI/Button'
import Card from '../components/UI/Card'
import { useMusic } from '../contexts'
import musicService from '../services/musicService'
import { Song } from '../types'

const SongDetailPage: React.FC = () => {
  const { songId } = useParams<{ songId: string }>()
  const navigate = useNavigate()
  const { currentSong, isPlaying, playSong, togglePlayPause, handleSongEnd } =
    useMusic()
  const [song, setSong] = useState<Song | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showLyricsUpload, setShowLyricsUpload] = useState(false)

  useEffect(() => {
    const loadSong = async () => {
      if (!songId) {
        setError('Song ID is required')
        setLoading(false)
        return
      }

      try {
        setLoading(true)
        setError(null)
        const songData = await musicService.getSong(songId)
        setSong(songData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load song')
      } finally {
        setLoading(false)
      }
    }

    loadSong()
  }, [songId])

  const formatDuration = (seconds?: number): string => {
    if (!seconds) return 'N/A'
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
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

  const handleBack = () => {
    navigate(-1)
  }

  const handleLyricsUpload = () => {
    setShowLyricsUpload(true)
    // This will be implemented in task 10.1
  }

  const handlePlaySong = () => {
    if (song) {
      playSong(song)
    }
  }

  const isCurrentSong = currentSong?._id === song?._id

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <button
            onClick={handleBack}
            className="p-2 text-gray-600 hover:text-gray-900 transition-colors"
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
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <div className="h-8 bg-gray-200 rounded w-48 animate-pulse"></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <div className="animate-pulse space-y-4">
                <div className="h-6 bg-gray-200 rounded w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                <div className="h-32 bg-gray-200 rounded"></div>
              </div>
            </Card>
          </div>
          <div className="space-y-6">
            <Card>
              <div className="animate-pulse space-y-4">
                <div className="h-4 bg-gray-200 rounded w-full"></div>
                <div className="h-4 bg-gray-200 rounded w-3/4"></div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    )
  }

  if (error || !song) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <button
            onClick={handleBack}
            className="p-2 text-gray-600 hover:text-gray-900 transition-colors"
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
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <h1 className="text-2xl font-bold text-gray-900">Song Not Found</h1>
        </div>

        <Card className="text-center" padding="lg">
          <div className="text-red-500 mb-4">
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
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-700 mb-2">
            Unable to Load Song
          </h2>
          <p className="text-gray-600 mb-4">
            {error || 'The requested song could not be found.'}
          </p>
          <Button onClick={handleBack}>Go Back</Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with Back Button */}
      <div className="flex items-center gap-4">
        <button
          onClick={handleBack}
          className="p-2 text-gray-600 hover:text-gray-900 transition-colors rounded-md hover:bg-gray-100"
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
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 truncate">
            {song.title}
          </h1>
          {song.titleKannada && (
            <p className="text-lg text-gray-600 truncate">
              {song.titleKannada}
            </p>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Lyrics */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-900">Lyrics</h2>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLyricsUpload}
                className="text-sm"
              >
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
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  />
                </svg>
                Upload Lyrics
              </Button>
            </div>

            <LyricsViewer
              lyricsImages={song.lyricsImages}
              fallbackLyrics={song.lyrics}
              allowLanguageSwitch={true}
            />
          </Card>
        </div>

        {/* Right Column - Song Info and Audio Player */}
        <div className="space-y-6">
          {/* Song Information */}
          <Card>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Song Information
            </h3>
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium text-gray-500">
                  Artist
                </label>
                <p className="text-gray-900">{song.artist}</p>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-500">
                  Category
                </label>
                <div className="mt-1">
                  <span
                    className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(song.category)}`}
                  >
                    {song.category}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-500">
                  Duration
                </label>
                <p className="text-gray-900">{formatDuration(song.duration)}</p>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-500">
                  Available Content
                </label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {(song.songFileUrl || (song.audioUrl && !song.audioUrl.includes('youtube.com') && !song.audioUrl.includes('youtu.be'))) && (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-green-100 text-green-800">
                      <svg
                        className="w-3 h-3 mr-1"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Audio
                    </span>
                  )}
                  {(song.youtubeUrl || (song.audioUrl && (song.audioUrl.includes('youtube.com') || song.audioUrl.includes('youtu.be')))) && (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-red-100 text-red-800">
                      <svg
                        className="w-3 h-3 mr-1"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                      </svg>
                      YouTube
                    </span>
                  )}
                  {(song.lyricsImages.english || song.lyricsImages.kannada) && (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-blue-100 text-blue-800">
                      <svg
                        className="w-3 h-3 mr-1"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Lyrics Images
                    </span>
                  )}
                  {song.lyrics && (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-purple-100 text-purple-800">
                      <svg
                        className="w-3 h-3 mr-1"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z"
                          clipRule="evenodd"
                        />
                      </svg>
                      Text Lyrics
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Audio/Video Player */}
          {(song.songFileUrl || song.audioUrl || song.youtubeUrl) && (
            <Card>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                {(song.youtubeUrl || (song.audioUrl && (song.audioUrl.includes('youtube.com') || song.audioUrl.includes('youtu.be')))) ? 'Video Player' : 'Audio Player'}
              </h3>
              <AudioPlayer
                song={isCurrentSong ? currentSong : song}
                isPlaying={isCurrentSong && isPlaying}
                onPlayPause={isCurrentSong ? togglePlayPause : handlePlaySong}
                onSongEnd={handleSongEnd}
              />
            </Card>
          )}

          {/* Placeholder for Lyrics Upload Component */}
          {showLyricsUpload && (
            <Card>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Upload Lyrics
              </h3>
              <div className="text-center py-8 text-gray-500">
                <p>
                  Lyrics upload functionality will be implemented in task 10.1
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowLyricsUpload(false)}
                  className="mt-4"
                >
                  Close
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

export default SongDetailPage
