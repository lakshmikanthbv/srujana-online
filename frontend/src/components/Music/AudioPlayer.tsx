import React, { useEffect, useRef, useState } from 'react'
import { Song } from '../../types'
import { getPlaybackInfo, getYouTubeVideoId, validateFileUrl } from '../../utils/fileUtils'

interface AudioPlayerProps {
  song: Song | null
  isPlaying: boolean
  onPlayPause: () => void
  onSongEnd?: () => void
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  song,
  isPlaying,
  onPlayPause,
  onSongEnd,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [isMuted, setIsMuted] = useState(false)
  const [urlValidation, setUrlValidation] = useState<{ isValid: boolean; error?: string }>({ isValid: true })

  // Validate file URLs when song changes
  useEffect(() => {
    if (!song) {
      setUrlValidation({ isValid: true })
      return
    }

    const playbackInfo = getPlaybackInfo(song)
    
    // Validate the primary playback URL
    const urlToValidate = playbackInfo.audioUrl || playbackInfo.youtubeUrl
    if (urlToValidate) {
      validateFileUrl(urlToValidate).then(setUrlValidation)
    } else {
      setUrlValidation({ isValid: true })
    }
  }, [song])

  // Update audio element when song changes
  useEffect(() => {
    if (!song) return
    
    const playbackInfo = getPlaybackInfo(song)
    if (audioRef.current && playbackInfo.preferredType === 'audio' && playbackInfo.audioUrl) {
      audioRef.current.src = playbackInfo.audioUrl
      audioRef.current.load()
      setCurrentTime(0)
    }
  }, [song])

  // Handle play/pause state changes for audio files
  useEffect(() => {
    if (!song) return
    
    const playbackInfo = getPlaybackInfo(song)
    if (audioRef.current && playbackInfo.preferredType === 'audio') {
      if (isPlaying) {
        audioRef.current.play().catch(console.error)
      } else {
        audioRef.current.pause()
      }
    }
  }, [isPlaying, song])

  // Handle volume changes
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume
    }
  }, [volume, isMuted])

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime)
    }
  }

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration)
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = parseFloat(e.target.value)
    setCurrentTime(newTime)
    if (audioRef.current) {
      audioRef.current.currentTime = newTime
    }
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value)
    setVolume(newVolume)
    setIsMuted(false)
  }

  const toggleMute = () => {
    setIsMuted(!isMuted)
  }

  const formatTime = (time: number): string => {
    if (isNaN(time)) return '0:00'
    const minutes = Math.floor(time / 60)
    const seconds = Math.floor(time % 60)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }

  const handleEnded = () => {
    setCurrentTime(0)
    onSongEnd?.()
  }

  const handleYouTubePlay = () => {
    if (!song) return
    
    const playbackInfo = getPlaybackInfo(song)
    const youtubeUrl = playbackInfo.youtubeUrl
    if (youtubeUrl) {
      window.open(youtubeUrl, '_blank', 'noopener,noreferrer')
    }
  }

  if (!song) {
    return (
      <div className="bg-gray-100 p-4 rounded-lg text-center text-gray-500">
        <div className="flex items-center justify-center mb-2">
          <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
          </svg>
        </div>
        <p>No song selected</p>
      </div>
    )
  }

  const playbackInfo = getPlaybackInfo(song)

  if (playbackInfo.preferredType === 'none') {
    return (
      <div className="bg-gray-100 p-4 rounded-lg text-center text-gray-500">
        <div className="flex items-center justify-center mb-2">
          <svg
            className="w-8 h-8 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1}
              d="M9.172 16.172a4 4 0 015.656 0M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
        </div>
        <p>No audio or video available for this song</p>
      </div>
    )
  }

  // Show URL validation error if present
  if (!urlValidation.isValid) {
    return (
      <div className="bg-red-50 border border-red-200 p-4 rounded-lg text-center">
        <div className="flex items-center justify-center mb-2">
          <svg
            className="w-8 h-8 text-red-400"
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
        <p className="text-red-700 font-medium">Content Unavailable</p>
        <p className="text-red-600 text-sm mt-1">{urlValidation.error}</p>
      </div>
    )
  }

  // YouTube Player Component
  if (playbackInfo.preferredType === 'youtube') {
    const videoId = getYouTubeVideoId(playbackInfo.youtubeUrl || '')
    const thumbnailUrl = song?.youtubeMetadata?.thumbnail || 
      (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : '')

    return (
      <div className="bg-white border border-gray-200 rounded-lg p-3 sm:p-4 shadow-sm">
        {/* Song Info */}
        <div className="mb-3 sm:mb-4">
          <div className="flex items-center gap-2 mb-2">
            <svg
              className="w-5 h-5 text-red-600"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
            </svg>
            <span className="text-sm font-medium text-gray-600">YouTube Video</span>
          </div>
          <h3 className="font-semibold text-base sm:text-lg text-gray-900 truncate">
            {song.youtubeMetadata?.title || song.title}
          </h3>
          <p className="text-gray-600 text-sm truncate">{song.artist}</p>
        </div>

        {/* YouTube Thumbnail */}
        {thumbnailUrl && (
          <div className="mb-4">
            <div className="relative rounded-lg overflow-hidden bg-gray-100">
              <img
                src={thumbnailUrl}
                alt="YouTube video thumbnail"
                className="w-full h-32 sm:h-40 object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-30">
                <div className="w-12 h-12 bg-red-600 rounded-full flex items-center justify-center">
                  <svg
                    className="w-6 h-6 text-white ml-1"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* YouTube Controls */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={handleYouTubePlay}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 touch-manipulation font-medium"
            style={{ minHeight: '44px' }}
          >
            <svg
              className="w-5 h-5"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
            </svg>
            Watch on YouTube
          </button>
          
          {song?.youtubeMetadata?.channelName && (
            <div className="flex items-center justify-center px-3 py-2 bg-gray-100 rounded-lg text-sm text-gray-600">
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
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              {song.youtubeMetadata.channelName}
            </div>
          )}
        </div>

        {/* Duration Info */}
        {(song?.youtubeMetadata?.duration || song?.duration) && (
          <div className="mt-3 text-center text-sm text-gray-500">
            Duration: {formatTime(song.youtubeMetadata?.duration || song.duration || 0)}
          </div>
        )}
      </div>
    )
  }

  // Audio Player Component
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-3 sm:p-4 shadow-sm">
      <audio
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        preload="metadata"
        // Mobile optimizations
        playsInline
        controls={false} // We use custom controls
      />

      {/* Song Info */}
      <div className="mb-3 sm:mb-4">
        <div className="flex items-center gap-2 mb-2">
          <svg
            className="w-5 h-5 text-blue-600"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217z"
              clipRule="evenodd"
            />
          </svg>
          <span className="text-sm font-medium text-gray-600">Audio File</span>
        </div>
        <h3 className="font-semibold text-base sm:text-lg text-gray-900 truncate">
          {song.title}
        </h3>
        <p className="text-gray-600 text-sm truncate">{song.artist}</p>
      </div>

      {/* Progress Bar - Larger touch target on mobile */}
      <div className="mb-3 sm:mb-4">
        <input
          type="range"
          min="0"
          max={duration || 0}
          value={currentTime}
          onChange={handleSeek}
          className="w-full h-3 sm:h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider touch-manipulation"
          style={{
            // Ensure larger touch target on mobile
            minHeight: '44px',
            padding: '16px 0',
          }}
        />
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Controls - Mobile optimized layout */}
      <div className="flex items-center justify-between">
        {/* Play/Pause Button - Larger on mobile */}
        <button
          onClick={onPlayPause}
          className="flex items-center justify-center w-14 h-14 sm:w-12 sm:h-12 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 touch-manipulation"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          style={{ minHeight: '44px', minWidth: '44px' }}
        >
          {isPlaying ? (
            <svg
              className="w-6 h-6 sm:w-6 sm:h-6"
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
              className="w-6 h-6 sm:w-6 sm:h-6 ml-1"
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

        {/* Volume Control - Hidden on small screens, shown on larger screens */}
        <div className="hidden sm:flex items-center space-x-2">
          <button
            onClick={toggleMute}
            className="text-gray-600 hover:text-gray-800 active:text-gray-900 focus:outline-none p-2 touch-manipulation"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            style={{ minHeight: '44px', minWidth: '44px' }}
          >
            {isMuted || volume === 0 ? (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.824L4.5 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.5l3.883-3.824a1 1 0 011.617.824zM12 8a1 1 0 012 0v4a1 1 0 11-2 0V8z"
                  clipRule="evenodd"
                />
                <path d="M16.707 9.293a1 1 0 010 1.414l-1.414 1.414a1 1 0 01-1.414-1.414l1.414-1.414a1 1 0 011.414 0z" />
                <path d="M15.293 9.293a1 1 0 011.414 0l1.414 1.414a1 1 0 01-1.414 1.414l-1.414-1.414a1 1 0 010-1.414z" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.824L4.5 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.5l3.883-3.824a1 1 0 011.617.824zM12 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm4-1a1 1 0 011 1v4a1 1 0 11-2 0V8a1 1 0 011-1z"
                  clipRule="evenodd"
                />
              </svg>
            )}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={volume}
            onChange={handleVolumeChange}
            className="w-20 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider touch-manipulation"
            aria-label="Volume"
            style={{ minHeight: '44px', padding: '16px 0' }}
          />
        </div>

        {/* Mobile Volume Control - Simplified */}
        <div className="sm:hidden">
          <button
            onClick={toggleMute}
            className="text-gray-600 hover:text-gray-800 active:text-gray-900 focus:outline-none p-3 touch-manipulation"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            style={{ minHeight: '44px', minWidth: '44px' }}
          >
            {isMuted || volume === 0 ? (
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.824L4.5 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.5l3.883-3.824a1 1 0 011.617.824zM12 8a1 1 0 012 0v4a1 1 0 11-2 0V8z"
                  clipRule="evenodd"
                />
                <path d="M16.707 9.293a1 1 0 010 1.414l-1.414 1.414a1 1 0 01-1.414-1.414l1.414-1.414a1 1 0 011.414 0z" />
                <path d="M15.293 9.293a1 1 0 011.414 0l1.414 1.414a1 1 0 01-1.414 1.414l-1.414-1.414a1 1 0 010-1.414z" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.824L4.5 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.5l3.883-3.824a1 1 0 011.617.824zM12 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm4-1a1 1 0 011 1v4a1 1 0 11-2 0V8a1 1 0 011-1z"
                  clipRule="evenodd"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
