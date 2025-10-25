export interface YouTubeMetadata {
  title: string
  thumbnail: string
  duration?: number // in seconds
  channelName: string
  videoId: string
}

export interface YouTubeValidationResult {
  isValid: boolean
  error?: string
  metadata?: YouTubeMetadata
}

export class YouTubeService {
  private readonly youtubeApiKey: string
  private readonly apiBaseUrl = 'https://www.googleapis.com/youtube/v3'

  constructor() {
    this.youtubeApiKey = process.env.YOUTUBE_API_KEY || ''
  }

  /**
   * Validate YouTube URL format and extract video ID
   */
  validateYouTubeUrl(url: string): {
    isValid: boolean
    videoId?: string
    error?: string
  } {
    if (!url || typeof url !== 'string') {
      return {
        isValid: false,
        error: 'URL is required',
      }
    }

    // YouTube URL patterns
    const patterns = [
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})(?:&.*)?$/,
      /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
    ]

    for (const pattern of patterns) {
      const match = url.match(pattern)
      if (match && match[1]) {
        return {
          isValid: true,
          videoId: match[1],
        }
      }
    }

    return {
      isValid: false,
      error:
        'Invalid YouTube URL format. Please provide a valid YouTube video URL.',
    }
  }

  /**
   * Extract video ID from YouTube URL
   */
  extractVideoId(url: string): string | null {
    const validation = this.validateYouTubeUrl(url)
    return validation.videoId || null
  }

  /**
   * Fetch video metadata from YouTube API
   */
  async fetchVideoMetadata(videoId: string): Promise<YouTubeMetadata | null> {
    if (!this.youtubeApiKey) {
      console.warn(
        'YouTube API key not configured. Metadata extraction disabled.'
      )
      return null
    }

    try {
      const response = await fetch(
        `${this.apiBaseUrl}/videos?id=${videoId}&key=${this.youtubeApiKey}&part=snippet,contentDetails`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          // Add timeout
          signal: AbortSignal.timeout(10000), // 10 second timeout
        }
      )

      if (!response.ok) {
        console.error(
          'YouTube API error:',
          response.status,
          response.statusText
        )
        return null
      }

      const data = (await response.json()) as any

      if (!data.items || data.items.length === 0) {
        console.error('Video not found or not accessible')
        return null
      }

      const video = data.items[0]
      const snippet = video.snippet
      const contentDetails = video.contentDetails

      // Parse duration from ISO 8601 format (PT4M13S -> 253 seconds)
      const duration = this.parseDuration(contentDetails.duration)

      // Get the best available thumbnail
      const thumbnails = snippet.thumbnails
      const thumbnail =
        thumbnails.maxres?.url ||
        thumbnails.high?.url ||
        thumbnails.medium?.url ||
        thumbnails.default?.url ||
        ''

      return {
        title: snippet.title || 'Unknown Title',
        thumbnail,
        duration,
        channelName: snippet.channelTitle || 'Unknown Channel',
        videoId,
      }
    } catch (error) {
      console.error('YouTube metadata fetch error:', error)
      return null
    }
  }

  /**
   * Parse ISO 8601 duration format to seconds
   */
  private parseDuration(duration: string): number | undefined {
    if (!duration) return undefined

    // Parse PT4M13S format
    const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
    if (!match) return undefined

    const hours = parseInt(match[1] || '0', 10)
    const minutes = parseInt(match[2] || '0', 10)
    const seconds = parseInt(match[3] || '0', 10)

    return hours * 3600 + minutes * 60 + seconds
  }

  /**
   * Validate YouTube URL and fetch metadata
   */
  async validateAndFetchMetadata(
    url: string
  ): Promise<YouTubeValidationResult> {
    // First validate URL format
    const urlValidation = this.validateYouTubeUrl(url)
    if (!urlValidation.isValid) {
      return {
        isValid: false,
        error: urlValidation.error,
      }
    }

    const videoId = urlValidation.videoId!

    // Try to fetch metadata if API key is available
    if (this.youtubeApiKey) {
      try {
        const metadata = await this.fetchVideoMetadata(videoId)
        if (metadata) {
          return {
            isValid: true,
            metadata,
          }
        } else {
          // Video exists but metadata fetch failed
          return {
            isValid: true,
            metadata: {
              title: 'YouTube Video',
              thumbnail: '',
              channelName: 'Unknown Channel',
              videoId,
            },
          }
        }
      } catch (error) {
        console.error('Metadata fetch failed:', error)
        // Still consider URL valid even if metadata fetch fails
        return {
          isValid: true,
          metadata: {
            title: 'YouTube Video',
            thumbnail: '',
            channelName: 'Unknown Channel',
            videoId,
          },
        }
      }
    }

    // No API key available, just validate URL format
    return {
      isValid: true,
      metadata: {
        title: 'YouTube Video',
        thumbnail: '',
        channelName: 'Unknown Channel',
        videoId,
      },
    }
  }

  /**
   * Generate YouTube embed URL
   */
  generateEmbedUrl(videoId: string): string {
    return `https://www.youtube.com/embed/${videoId}`
  }

  /**
   * Generate YouTube watch URL
   */
  generateWatchUrl(videoId: string): string {
    return `https://www.youtube.com/watch?v=${videoId}`
  }

  /**
   * Generate YouTube thumbnail URL
   */
  generateThumbnailUrl(
    videoId: string,
    quality: 'default' | 'medium' | 'high' | 'maxres' = 'high'
  ): string {
    const qualityMap = {
      default: 'default',
      medium: 'mqdefault',
      high: 'hqdefault',
      maxres: 'maxresdefault',
    }

    return `https://img.youtube.com/vi/${videoId}/${qualityMap[quality]}.jpg`
  }

  /**
   * Check if YouTube API is configured
   */
  isApiConfigured(): boolean {
    return !!this.youtubeApiKey
  }

  /**
   * Format duration for display (seconds to MM:SS or HH:MM:SS)
   */
  formatDuration(seconds: number): string {
    if (seconds < 0) return '0:00'

    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    } else {
      return `${minutes}:${secs.toString().padStart(2, '0')}`
    }
  }
}

// Create and export service instance
export const youTubeService = new YouTubeService()
