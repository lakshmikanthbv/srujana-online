import React from 'react'
import { useMusic } from '../../contexts'

interface MiniPlayerProps {
  className?: string
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({ className = '' }) => {
  const { currentSong, isPlaying, togglePlayPause, stopPlayback } = useMusic()

  if (!currentSong) {
    return null
  }

  return (
    <div className={`bg-white border-t border-gray-200 shadow-lg ${className}`}>
      <div className="flex items-center px-4 py-3 space-x-3">
        {/* Song Info */}
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-medium text-gray-900 truncate">
            {currentSong.title}
          </h4>
          <p className="text-xs text-gray-500 truncate">{currentSong.artist}</p>
        </div>

        {/* Controls */}
        <div className="flex items-center space-x-2">
          {/* Play/Pause Button */}
          <button
            onClick={togglePlayPause}
            className="flex items-center justify-center w-10 h-10 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 touch-manipulation"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            style={{ minHeight: '44px', minWidth: '44px' }}
          >
            {isPlaying ? (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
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

          {/* Close Button */}
          <button
            onClick={stopPlayback}
            className="flex items-center justify-center w-8 h-8 text-gray-400 hover:text-gray-600 active:text-gray-800 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 touch-manipulation"
            aria-label="Stop playback"
            style={{ minHeight: '44px', minWidth: '44px' }}
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
