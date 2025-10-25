// TypeScript type definitions for the application

export interface User {
  _id: string
  name: string
  email: string
  role: 'student' | 'admin'
  favorites: string[]
  createdAt: string // ISO string format from backend Date conversion
  updatedAt: string // ISO string format from backend Date conversion
}

export interface Song {
  _id: string
  title: string // English name - common identifier
  titleKannada?: string // Optional Kannada title
  artist: string
  category: 'Classical' | 'Folk' | 'Devotional' | 'Bhava Geete' | 'Janapada Geete' | 'Devara Naama' | 'Tatva Geete' | 'Desha Bhakti Geete' | 'Others'
  lyrics: string // Text fallback lyrics
  audioUrl?: string // Legacy field - for backward compatibility
  songFileUrl?: string // Direct audio file URL
  youtubeUrl?: string // YouTube video URL
  youtubeMetadata?: {
    title: string
    thumbnail: string
    duration?: number
    channelName: string
    videoId: string
  }
  duration?: number // in seconds - optional if no audio
  lyricsImages: {
    english?: string // S3 URL for English lyrics image
    kannada?: string // S3 URL for Kannada lyrics image
  }
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface RegisterData {
  name: string
  email: string
  password: string
}

export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  message?: string
  error?: {
    message: string
    code: string
    details?: Record<string, string> // For field-specific validation errors
  }
}

export interface ApiError {
  message: string
  code: string
  status?: number
  details?: Record<string, string>
}

export interface AuthContextType {
  user: User | null
  login: (credentials: LoginCredentials) => Promise<void>
  register: (userData: RegisterData) => Promise<void>
  logout: () => void
  loading: boolean
}

export interface LyricsUpload {
  _id: string
  songTitle: string // English song name - common identifier
  language: 'english' | 'kannada'
  uploadedBy: string // user ID
  fileName: string
  s3Key: string
  s3Url: string
  fileSize: number // in bytes
  mimeType: string
  status: 'pending' | 'approved' | 'rejected'
  reviewedBy?: string // admin user ID
  reviewedAt?: string
  rejectionReason?: string
  isReplacement: boolean // true if replacing existing lyrics
  replacedLyricsId?: string // ID of lyrics being replaced
  createdAt: string
  updatedAt: string
}

export interface MusicContextType {
  currentSong: Song | null
  isPlaying: boolean
  favorites: string[]
  playSong: (song: Song) => void
  toggleFavorite: (songId: string) => void
  songs: Song[]
  loading: boolean
  togglePlayPause: () => void
  stopPlayback: () => void
  handleSongEnd: () => void
  loadSongs: () => Promise<void>
}

export interface UploadLyricsRequest {
  songTitle: string
  language: 'english' | 'kannada'
  isReplacement?: boolean
  replacedLyricsId?: string
}

export interface ApproveLyricsRequest {
  approved: boolean
  rejectionReason?: string
}
