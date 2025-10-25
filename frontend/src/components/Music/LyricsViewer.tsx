import React, { useState } from 'react'

interface LyricsViewerProps {
  lyricsImages: {
    english?: string
    kannada?: string
  }
  fallbackLyrics: string
  allowLanguageSwitch?: boolean
  className?: string
}

const LyricsViewer: React.FC<LyricsViewerProps> = ({
  lyricsImages,
  fallbackLyrics,
  allowLanguageSwitch = true,
  className = '',
}) => {
  const [selectedLanguage, setSelectedLanguage] = useState<
    'english' | 'kannada'
  >('english')
  const [imageError, setImageError] = useState<{
    english?: boolean
    kannada?: boolean
  }>({})
  const [imageLoading, setImageLoading] = useState<{
    english?: boolean
    kannada?: boolean
  }>({})
  const [isZoomed, setIsZoomed] = useState(false)

  const hasEnglishImage = lyricsImages.english && !imageError.english
  const hasKannadaImage = lyricsImages.kannada && !imageError.kannada
  const hasAnyImage = hasEnglishImage || hasKannadaImage

  // Auto-select available language if current selection is not available
  React.useEffect(() => {
    if (selectedLanguage === 'english' && !hasEnglishImage && hasKannadaImage) {
      setSelectedLanguage('kannada')
    } else if (
      selectedLanguage === 'kannada' &&
      !hasKannadaImage &&
      hasEnglishImage
    ) {
      setSelectedLanguage('english')
    }
  }, [selectedLanguage, hasEnglishImage, hasKannadaImage])

  const handleImageError = (language: 'english' | 'kannada') => {
    setImageError(prev => ({ ...prev, [language]: true }))
    setImageLoading(prev => ({ ...prev, [language]: false }))
  }

  const handleImageLoad = (language: 'english' | 'kannada') => {
    setImageLoading(prev => ({ ...prev, [language]: false }))
  }

  const handleImageLoadStart = (language: 'english' | 'kannada') => {
    setImageLoading(prev => ({ ...prev, [language]: true }))
  }

  const currentImage =
    selectedLanguage === 'english' ? lyricsImages.english : lyricsImages.kannada
  const currentImageAvailable =
    selectedLanguage === 'english' ? hasEnglishImage : hasKannadaImage
  const currentImageLoading =
    selectedLanguage === 'english' ? imageLoading.english : imageLoading.kannada

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Language Toggle - Only show if both languages are available */}
      {allowLanguageSwitch && hasEnglishImage && hasKannadaImage && (
        <div className="flex justify-center">
          <div className="inline-flex rounded-md shadow-sm" role="group">
            <button
              type="button"
              onClick={() => setSelectedLanguage('english')}
              className={`px-4 py-2 text-sm font-medium border rounded-l-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                selectedLanguage === 'english'
                  ? 'bg-blue-500 text-white border-blue-500'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setSelectedLanguage('kannada')}
              className={`px-4 py-2 text-sm font-medium border-t border-b border-r rounded-r-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                selectedLanguage === 'kannada'
                  ? 'bg-blue-500 text-white border-blue-500'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              ಕನ್ನಡ
            </button>
          </div>
        </div>
      )}

      {/* Single Language Toggle - Show if only one language is available */}
      {allowLanguageSwitch && hasEnglishImage !== hasKannadaImage && (
        <div className="flex justify-center">
          <span className="inline-flex items-center px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md">
            {hasEnglishImage ? 'English' : 'ಕನ್ನಡ'} Lyrics
          </span>
        </div>
      )}

      {/* Lyrics Content */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {hasAnyImage && currentImageAvailable ? (
          <div className="relative">
            {/* Loading State */}
            {currentImageLoading && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-50 z-10">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                <span className="ml-3 text-gray-600">Loading lyrics...</span>
              </div>
            )}

            {/* Lyrics Image */}
            <div className="cursor-pointer" onClick={() => setIsZoomed(true)}>
              <img
                src={currentImage}
                alt={`${selectedLanguage === 'english' ? 'English' : 'Kannada'} lyrics`}
                className="w-full h-auto max-h-96 object-contain bg-gray-50 transition-transform hover:scale-105"
                onError={() => handleImageError(selectedLanguage)}
                onLoad={() => handleImageLoad(selectedLanguage)}
                onLoadStart={() => handleImageLoadStart(selectedLanguage)}
              />
            </div>

            {/* Zoom Hint */}
            <div className="absolute top-2 right-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded">
              <svg
                className="w-3 h-3 inline mr-1"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7"
                />
              </svg>
              Click to zoom
            </div>
          </div>
        ) : (
          /* Fallback Text Lyrics */
          <div className="p-6">
            <div className="flex items-center gap-2 mb-4">
              <svg
                className="w-5 h-5 text-gray-400"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z"
                  clipRule="evenodd"
                />
              </svg>
              <h3 className="text-lg font-medium text-gray-900">Lyrics</h3>
            </div>

            {fallbackLyrics ? (
              <div className="prose prose-sm max-w-none">
                <pre className="whitespace-pre-wrap text-gray-700 font-sans leading-relaxed">
                  {fallbackLyrics}
                </pre>
              </div>
            ) : (
              <div className="text-center py-8">
                <div className="text-gray-400 mb-2">
                  <svg
                    className="w-12 h-12 mx-auto"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                </div>
                <p className="text-gray-500">No lyrics available</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Image Error State */}
      {hasAnyImage && !currentImageAvailable && (
        <div className="text-center py-4">
          <p className="text-sm text-red-600 mb-2">
            Failed to load{' '}
            {selectedLanguage === 'english' ? 'English' : 'Kannada'} lyrics
            image
          </p>
          {fallbackLyrics && (
            <p className="text-xs text-gray-500">Showing text lyrics instead</p>
          )}
        </div>
      )}

      {/* Zoom Modal */}
      {isZoomed && currentImage && (
        <div
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4"
          onClick={() => setIsZoomed(false)}
        >
          <div className="relative max-w-full max-h-full">
            {/* Close Button */}
            <button
              onClick={() => setIsZoomed(false)}
              className="absolute top-4 right-4 text-white bg-black bg-opacity-50 rounded-full p-2 hover:bg-opacity-75 transition-colors z-10"
              aria-label="Close zoom view"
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
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>

            {/* Zoomed Image */}
            <img
              src={currentImage}
              alt={`${selectedLanguage === 'english' ? 'English' : 'Kannada'} lyrics (zoomed)`}
              className="max-w-full max-h-full object-contain"
              onClick={e => e.stopPropagation()} // Prevent closing when clicking on image
            />

            {/* Language Indicator */}
            <div className="absolute bottom-4 left-4 bg-black bg-opacity-50 text-white px-3 py-1 rounded">
              {selectedLanguage === 'english' ? 'English' : 'ಕನ್ನಡ'} Lyrics
            </div>

            {/* Instructions */}
            <div className="absolute bottom-4 right-4 bg-black bg-opacity-50 text-white text-sm px-3 py-1 rounded">
              Click outside to close
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default LyricsViewer
