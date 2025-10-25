import { Song } from '../types'

export interface FileInfo {
  url: string
  type: 'audio' | 'video' | 'image' | 'youtube'
  mimeType?: string
  isExpired?: boolean
  expiresAt?: Date
}

export interface PlaybackInfo {
  hasDirectAudio: boolean
  hasYouTube: boolean
  audioUrl?: string
  youtubeUrl?: string
  preferredType: 'audio' | 'youtube' | 'none'
}

/**
 * Detect file type from URL or MIME type
 */
export function detectFileType(url: string, mimeType?: string): 'audio' | 'video' | 'image' | 'youtube' {
  // Check for YouTube URLs first
  if (isYouTubeUrl(url)) {
    return 'youtube'
  }

  // Use MIME type if available
  if (mimeType) {
    if (mimeType.startsWith('audio/')) return 'audio'
    if (mimeType.startsWith('video/')) return 'video'
    if (mimeType.startsWith('image/')) return 'image'
  }

  // Fallback to file extension
  const extension = getFileExtension(url).toLowerCase()
  
  // Audio extensions
  if (['.mp3', '.wav', '.m4a', '.flac', '.aac', '.ogg'].includes(extension)) {
    return 'audio'
  }
  
  // Video extensions
  if (['.mp4', '.avi', '.mov', '.webm', '.mkv', '.wmv'].includes(extension)) {
    return 'video'
  }
  
  // Image extensions
  if (['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'].includes(extension)) {
    return 'image'
  }

  // Default to audio for unknown types
  return 'audio'
}

/**
 * Check if URL is a YouTube URL
 */
export function isYouTubeUrl(url: string): boolean {
  if (!url) return false
  
  const youtubePatterns = [
    /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
  ]
  
  return youtubePatterns.some(pattern => pattern.test(url))
}

/**
 * Extract YouTube video ID from URL
 */
export function getYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
  ]
  
  for (const pattern of patterns) {
    const match = url.match(pattern)
    if (match) return match[1]
  }
  return null
}

/**
 * Generate YouTube thumbnail URL
 */
export function getYouTubeThumbnail(videoId: string, quality: 'default' | 'medium' | 'high' | 'maxres' = 'high'): string {
  const qualityMap = {
    default: 'default',
    medium: 'mqdefault',
    high: 'hqdefault',
    maxres: 'maxresdefault'
  }
  
  return `https://img.youtube.com/vi/${videoId}/${qualityMap[quality]}.jpg`
}

/**
 * Get file extension from URL
 */
export function getFileExtension(url: string): string {
  try {
    const urlObj = new URL(url)
    const pathname = urlObj.pathname
    const lastDot = pathname.lastIndexOf('.')
    return lastDot !== -1 ? pathname.substring(lastDot) : ''
  } catch {
    // If URL parsing fails, try simple string extraction
    const lastDot = url.lastIndexOf('.')
    const lastSlash = url.lastIndexOf('/')
    if (lastDot > lastSlash) {
      return url.substring(lastDot)
    }
    return ''
  }
}

/**
 * Check if URL is likely expired (for presigned URLs)
 */
export function isUrlLikelyExpired(url: string): boolean {
  try {
    const urlObj = new URL(url)
    
    // Check for AWS S3 presigned URL patterns
    if (urlObj.hostname.includes('amazonaws.com') || urlObj.hostname.includes('s3')) {
      const expires = urlObj.searchParams.get('X-Amz-Expires') || urlObj.searchParams.get('Expires')
      const date = urlObj.searchParams.get('X-Amz-Date') || urlObj.searchParams.get('Date')
      
      if (expires && date) {
        const expirationTime = new Date(date).getTime() + (parseInt(expires) * 1000)
        return Date.now() > expirationTime
      }
    }
    
    return false
  } catch {
    return false
  }
}

/**
 * Get playback information for a song
 */
export function getPlaybackInfo(song: Song): PlaybackInfo {
  const hasDirectAudio = Boolean(
    song.songFileUrl || 
    (song.audioUrl && !isYouTubeUrl(song.audioUrl))
  )
  
  const hasYouTube = Boolean(
    song.youtubeUrl || 
    (song.audioUrl && isYouTubeUrl(song.audioUrl))
  )
  
  let audioUrl: string | undefined
  let youtubeUrl: string | undefined
  let preferredType: 'audio' | 'youtube' | 'none' = 'none'
  
  // Priority: songFileUrl > non-YouTube audioUrl > youtubeUrl > YouTube audioUrl
  if (song.songFileUrl) {
    audioUrl = song.songFileUrl
    preferredType = 'audio'
  } else if (song.audioUrl && !isYouTubeUrl(song.audioUrl)) {
    audioUrl = song.audioUrl
    preferredType = 'audio'
  } else if (song.youtubeUrl) {
    youtubeUrl = song.youtubeUrl
    preferredType = 'youtube'
  } else if (song.audioUrl && isYouTubeUrl(song.audioUrl)) {
    youtubeUrl = song.audioUrl
    preferredType = 'youtube'
  }
  
  return {
    hasDirectAudio,
    hasYouTube,
    audioUrl,
    youtubeUrl,
    preferredType
  }
}

/**
 * Validate file URL accessibility
 */
export async function validateFileUrl(url: string): Promise<{ isValid: boolean; error?: string }> {
  try {
    // Check if URL is likely expired
    if (isUrlLikelyExpired(url)) {
      return {
        isValid: false,
        error: 'File URL has expired'
      }
    }
    
    // For YouTube URLs, just validate format
    if (isYouTubeUrl(url)) {
      const videoId = getYouTubeVideoId(url)
      return {
        isValid: Boolean(videoId),
        error: videoId ? undefined : 'Invalid YouTube URL format'
      }
    }
    
    // For other URLs, try a HEAD request to check accessibility
    const response = await fetch(url, { method: 'HEAD' })
    
    if (!response.ok) {
      return {
        isValid: false,
        error: `File not accessible (${response.status})`
      }
    }
    
    return { isValid: true }
  } catch (error) {
    return {
      isValid: false,
      error: error instanceof Error ? error.message : 'Failed to validate file URL'
    }
  }
}

/**
 * Format file size in human readable format
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

/**
 * Format duration in human readable format
 */
export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0:00'
  
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`
  }
  
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
}

/**
 * Get content type indicators for UI
 */
export function getContentIndicators(song: Song): Array<{
  type: string
  label: string
  icon: string
  color: string
}> {
  const indicators = []
  const playbackInfo = getPlaybackInfo(song)
  
  if (playbackInfo.hasDirectAudio) {
    const fileType = playbackInfo.audioUrl ? detectFileType(playbackInfo.audioUrl) : 'audio'
    indicators.push({
      type: fileType,
      label: fileType === 'video' ? 'Video' : 'Audio',
      icon: fileType === 'video' ? 'video' : 'audio',
      color: 'green'
    })
  }
  
  if (playbackInfo.hasYouTube) {
    indicators.push({
      type: 'youtube',
      label: 'YouTube',
      icon: 'youtube',
      color: 'red'
    })
  }
  
  if (song.lyricsImages?.english || song.lyricsImages?.kannada) {
    indicators.push({
      type: 'lyrics',
      label: 'Lyrics',
      icon: 'document',
      color: 'blue'
    })
  }
  
  return indicators
}

/**
 * Handle file URL refresh for expired presigned URLs
 */
export async function refreshFileUrl(songId: string, fileType: 'song' | 'lyrics' | 'thumbnail'): Promise<string | null> {
  try {
    // Call the backend API to generate a new presigned URL
    const response = await fetch(`/api/songs/${songId}/refresh-url/${fileType}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    })
    
    if (!response.ok) {
      throw new Error('Failed to refresh file URL')
    }
    
    const data = await response.json()
    return data.success ? data.data?.url || null : null
  } catch (error) {
    console.error('Error refreshing file URL:', error)
    return null
  }
}