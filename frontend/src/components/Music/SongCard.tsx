import React, { useState } from 'react'
import { useMusic } from '../../contexts'
import { Song } from '../../types'
import { formatDuration, getContentIndicators, getPlaybackInfo } from '../../utils/fileUtils'
import Card from '../UI/Card'
import TouchFeedback from '../UI/TouchFeedback'
import { AudioPlayer } from './AudioPlayer'
import LyricsViewer from './LyricsViewer'

interface SongCardProps {
  song: Song
  onSongSelect: (song: Song) => void
  showCategory?: boolean
  className?: string
  allowExpansion?: boolean
}

const SongCard: React.FC<SongCardProps> = ({
  song,
  onSongSelect,
  showCategory = true,
  className = '',
  allowExpansion = true,
}) => {
  const [isExpanded, setIsExpanded] = useState(false)
  const {
    currentSong,
    isPlaying,
    playSong,
    togglePlayPause,
    favorites,
    toggleFavorite,
    handleSongEnd,
  } = useMusic()
  // Get content information using utility functions
  const playbackInfo = getPlaybackInfo(song)
  const contentIndicators = getContentIndicators(song)
  const hasAudio = playbackInfo.hasDirectAudio || playbackInfo.hasYouTube
  const hasLyrics = Boolean(
    song.lyricsImages.english || song.lyricsImages.kannada
  )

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
  const isCurrentSong = currentSong?._id === song._id
  const isFavorite = favorites.includes(song._id)

  const handlePlayClick = () => {
    if (isCurrentSong) {
      togglePlayPause()
    } else {
      playSong(song)
    }
  }

  const handleFavoriteClick = () => {
    toggleFavorite(song._id)
  }

  const handleViewSong = () => {
    if (allowExpansion) {
      setIsExpanded(!isExpanded)
    } else {
      onSongSelect(song)
    }
  }

  const handleCollapseView = () => {
    setIsExpanded(false)
  }

  return (
    <Card className={`hover:shadow-md mobile-transition ${className} ${isExpanded ? 'ring-2 ring-blue-500' : ''}`}>
      <div className="space-y-3">
          {/* Header with title, play button, and category */}
          <div className="flex justify-between items-start gap-2">
            <div className="flex items-start gap-3 flex-1 min-w-0">
              {/* Play Button */}
              {hasAudio && (
                <div onClick={e => e.stopPropagation()}>
                  <TouchFeedback
                    onPress={handlePlayClick}
                    feedbackType="ripple"
                    rippleColor="rgba(37, 99, 235, 0.3)"
                  >
                    <button
                      className={`flex-shrink-0 w-11 h-11 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 touch-manipulation mobile-bounce ${
                        isCurrentSong && isPlaying
                          ? 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white'
                          : 'bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-600'
                      }`}
                      aria-label={isCurrentSong && isPlaying ? 'Pause' : 'Play'}
                      style={{ minHeight: '44px', minWidth: '44px' }}
                    >
                      {isCurrentSong && isPlaying ? (
                        <svg
                          className="w-4 h-4"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z"
                            clipRule="evenodd"
                          />
                        </svg>
                      ) : (
                        <svg
                          className="w-4 h-4 ml-0.5"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z"
                            clipRule="evenodd"
                          />
                        </svg>
                      )}
                    </button>
                  </TouchFeedback>
                </div>
              )}

              {/* Title and Kannada title */}
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-gray-900 truncate">
                  {song.title}
                </h3>
                {song.titleKannada && (
                  <p className="text-sm text-gray-600 truncate">
                    {song.titleKannada}
                  </p>
                )}
              </div>
            </div>

            {/* Favorite and Category */}
            <div className="flex items-center gap-2">
              {/* Favorite Button */}
              <div onClick={e => e.stopPropagation()}>
                <TouchFeedback
                  onPress={handleFavoriteClick}
                  feedbackType="scale"
                >
                  <button
                    className={`p-1 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 touch-manipulation mobile-bounce ${
                      isFavorite
                        ? 'text-red-500 hover:text-red-600 active:text-red-700'
                        : 'text-gray-400 hover:text-gray-500 active:text-gray-600'
                    }`}
                    aria-label={
                      isFavorite ? 'Remove from favorites' : 'Add to favorites'
                    }
                    style={{ minHeight: '44px', minWidth: '44px' }}
                  >
                    <svg
                      className="w-5 h-5"
                      fill={isFavorite ? 'currentColor' : 'none'}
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
                  </button>
                </TouchFeedback>
              </div>

              {/* Category badge */}
              {showCategory && (
                <span
                  className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(song.category)}`}
                >
                  {song.category}
                </span>
              )}
            </div>
          </div>

          {/* Artist */}
          <p className="text-sm text-gray-600 truncate">by {song.artist}</p>

          {/* Content indicators and duration */}
          <div className="flex justify-between items-center text-xs text-gray-500">
            <div className="flex gap-2">
              {contentIndicators.map((indicator: any, index: number) => (
                <span key={index} className="flex items-center gap-1">
                  {indicator.icon === 'audio' && (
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
                  )}
                  {indicator.icon === 'video' && (
                    <svg
                      className="w-3 h-3"
                      fill="currentColor"
                      viewBox="0 0 20 20"
                    >
                      <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z" />
                    </svg>
                  )}
                  {indicator.icon === 'youtube' && (
                    <svg
                      className="w-3 h-3"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                    </svg>
                  )}
                  {indicator.icon === 'document' && (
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
                  )}
                  {indicator.label}
                </span>
              ))}
              {hasLyrics && (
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
            <span>{formatDuration(song.duration || 0)}</span>
          </div>

          {/* Lyrics preview if available and not expanded */}
          {song.lyrics && !isExpanded && (
            <p className="text-xs text-gray-500 line-clamp-2">
              {song.lyrics.substring(0, 100)}...
            </p>
          )}

          {/* View Song Button */}
          {allowExpansion && (
            <div className="pt-2 border-t border-gray-100">
              <TouchFeedback
                onPress={handleViewSong}
                feedbackType="scale"
                className="w-full"
              >
                <button
                  className="w-full px-3 py-2 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 touch-manipulation"
                  style={{ minHeight: '44px' }}
                >
                  {isExpanded ? (
                    <>
                      <svg
                        className="w-4 h-4 inline mr-2"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 15l7-7 7 7"
                        />
                      </svg>
                      Collapse View
                    </>
                  ) : (
                    <>
                      <svg
                        className="w-4 h-4 inline mr-2"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                      View Song
                    </>
                  )}
                </button>
              </TouchFeedback>
            </div>
          )}
        </div>

        {/* Expanded Content */}
        {isExpanded && (
          <div className="mt-4 pt-4 border-t border-gray-200 space-y-4">
            {/* Song Information */}
            <div className="bg-gray-50 p-3 rounded-lg">
              <h4 className="text-sm font-semibold text-gray-900 mb-2">
                Song Information
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Artist:</span>
                  <span className="text-gray-900 font-medium">{song.artist}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Category:</span>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${getCategoryColor(song.category)}`}
                  >
                    {song.category}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Duration:</span>
                  <span className="text-gray-900">{formatDuration(song.duration || 0)}</span>
                </div>
              </div>
            </div>

            {/* Audio/Video Player */}
            {hasAudio && (
              <div>
                <h4 className="text-sm font-semibold text-gray-900 mb-2">
                  {playbackInfo.hasYouTube ? 'Video Player' : 'Audio Player'}
                </h4>
                <AudioPlayer
                  song={isCurrentSong ? currentSong : song}
                  isPlaying={isCurrentSong && isPlaying}
                  onPlayPause={isCurrentSong ? togglePlayPause : handlePlayClick}
                  onSongEnd={handleSongEnd}
                />
              </div>
            )}

            {/* Lyrics Viewer */}
            {(hasLyrics || song.lyrics) && (
              <div>
                <h4 className="text-sm font-semibold text-gray-900 mb-2">
                  Lyrics
                </h4>
                <div className="bg-white border border-gray-200 rounded-lg p-3 max-h-64 overflow-y-auto">
                  <LyricsViewer
                    lyricsImages={song.lyricsImages}
                    fallbackLyrics={song.lyrics}
                    allowLanguageSwitch={true}
                  />
                </div>
              </div>
            )}



            {/* Action Buttons */}
            <div className="flex gap-2 pt-2">
              <TouchFeedback
                onPress={handleCollapseView}
                feedbackType="scale"
                className="flex-1"
              >
                <button
                  className="w-full px-3 py-2 text-sm font-medium text-gray-600 hover:text-gray-700 hover:bg-gray-100 border border-gray-300 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 touch-manipulation"
                  style={{ minHeight: '44px' }}
                >
                  Collapse View
                </button>
              </TouchFeedback>
              
              <TouchFeedback
                onPress={() => onSongSelect(song)}
                feedbackType="scale"
                className="flex-1"
              >
                <button
                  className="w-full px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 touch-manipulation"
                  style={{ minHeight: '44px' }}
                >
                  Full Details
                </button>
              </TouchFeedback>
            </div>
          </div>
        )}
      </Card>
    )
}

export default SongCard
