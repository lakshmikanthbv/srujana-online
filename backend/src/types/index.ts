import { Request } from 'express'

// User types
export interface IUser {
  _id: string
  name: string
  email: string
  password: string
  role: 'student' | 'admin'
  favorites: string[]
  createdAt: Date
  updatedAt: Date
}

export interface IUserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>
  toJSON(): Omit<IUser, 'password'>
}

export type UserDocument = IUser & IUserMethods

// Song types - Enhanced version matching the Song model
export interface ISong {
  _id: string
  title: string // English name - common identifier
  titleKannada?: string // Optional Kannada title
  category:
    | 'Bhava Geete'
    | 'Janapada Geete'
    | 'Devara Naama'
    | 'Tatva Geete'
    | 'Desha Bhakti Geete'
    | 'Others'
  description?: string // Optional description
  tags: string[] // Array of tags

  // Content options (at least one required)
  songFileUrl?: string // S3 URL for uploaded audio/video file
  youtubeUrl?: string // YouTube URL
  lyricsFileUrl?: string // S3 URL for lyrics image file

  // Optional thumbnail
  thumbnailUrl?: string // S3 URL for thumbnail image

  // Metadata fields
  lastUpdatedDate: Date
  songFileMetadata?: {
    originalName: string
    size: number
    mimeType: string
    duration?: number // for audio/video files
  }
  lyricsFileMetadata?: {
    originalName: string
    size: number
    mimeType: string
    dimensions?: {
      width: number
      height: number
    }
  }
  thumbnailFileMetadata?: {
    originalName: string
    size: number
    mimeType: string
    dimensions?: {
      width: number
      height: number
    }
  }
  youtubeMetadata?: {
    title: string
    thumbnail: string
    duration?: number
    channelName: string
  }

  // Legacy fields for backward compatibility
  lyrics?: string // Text fallback lyrics - now optional
  lyricsImages?: {
    english?: string // S3 URL for English lyrics image
    kannada?: string // S3 URL for Kannada lyrics image
  }

  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

// Lyrics Upload types
export interface ILyricsUpload {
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
  reviewedAt?: Date
  rejectionReason?: string
  isReplacement: boolean // true if replacing existing lyrics
  replacedLyricsId?: string // ID of lyrics being replaced
  createdAt: Date
  updatedAt: Date
}

// API Request/Response types
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string
    email: string
    role: string
  }
}

export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  message?: string
  error?: {
    message: string
    code: string
  }
}

// Authentication types
export interface LoginCredentials {
  email: string
  password: string
}

export interface RegisterData {
  name: string
  email: string
  password: string
}

export interface JwtPayload {
  id: string
  email: string
  role: string
}

// Query types
export interface PaginationQuery {
  page?: number
  limit?: number
}

export interface SongQuery extends PaginationQuery {
  category?: string
  search?: string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

// Lyrics Upload API types
export interface UploadLyricsRequest {
  songTitle: string
  language: 'english' | 'kannada'
  isReplacement?: boolean
  replacedLyricsId?: string
  // File will be in req.file from multer
}

export interface UploadLyricsResponse {
  success: boolean
  upload: ILyricsUpload
  message: string
  requiresApproval: boolean // false for admin uploads
}

export interface ApproveLyricsRequest {
  approved: boolean
  rejectionReason?: string
}

export interface ApproveLyricsResponse {
  success: boolean
  upload: ILyricsUpload
  song?: ISong // updated song if approved
}

export interface LyricsUploadQuery extends PaginationQuery {
  status?: 'pending' | 'approved' | 'rejected'
  songTitle?: string
  language?: 'english' | 'kannada'
  uploadedBy?: string
}

// Search types
export interface SearchSongsQuery {
  query: string
  category?: string
  includeWithoutAudio?: boolean // include lyrics-only entries
}

export interface SearchResult {
  song: ISong
  matchType: 'title' | 'artist' | 'lyrics'
}

export interface SearchSongsResponse {
  success: boolean
  results: SearchResult[]
}
