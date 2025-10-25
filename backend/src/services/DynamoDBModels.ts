import { v4 as uuidv4 } from 'uuid'
import config from '../config'

// DynamoDB Table Names
export const TABLE_NAMES = {
  SONGS: `${config.DYNAMODB_TABLE_PREFIX}-Songs`,
  USERS: `${config.DYNAMODB_TABLE_PREFIX}-Users`,
  CATEGORIES: `${config.DYNAMODB_TABLE_PREFIX}-Categories`,
} as const

// Song Categories
export const SONG_CATEGORIES = [
  'Bhava Geete',
  'Janapada Geete',
  'Devara Naama',
  'Tatva Geete',
  'Desha Bhakti Geete',
  'Others',
] as const

export type SongCategory = typeof SONG_CATEGORIES[number]

// Song Status
export const SONG_STATUS = ['draft', 'published', 'archived'] as const
export type SongStatus = typeof SONG_STATUS[number]

// User Roles
export const USER_ROLES = ['student', 'admin'] as const
export type UserRole = typeof USER_ROLES[number]

// File Metadata Interface
export interface FileMetadata {
  originalName: string
  size: number
  mimeType: string
  key?: string // S3 key for file deletion
  duration?: number // for audio/video files
  dimensions?: {
    width: number
    height: number
  }
}

// YouTube Metadata Interface
export interface YouTubeMetadata {
  title: string
  thumbnail: string
  duration?: number
  channelName: string
  videoId: string
}

// DynamoDB Song Item Interface
export interface DynamoSongItem {
  PK: string // songId
  SK: string // "SONG"
  title: string
  titleKannada?: string
  category: SongCategory
  description?: string
  tags: string[]
  
  // Content URLs
  songFileUrl?: string
  youtubeUrl?: string
  lyricsFileUrl?: string
  thumbnailUrl?: string
  
  // File metadata
  songFileMetadata?: FileMetadata
  lyricsFileMetadata?: FileMetadata
  thumbnailFileMetadata?: FileMetadata
  youtubeMetadata?: YouTubeMetadata
  
  // Legacy fields for backward compatibility
  lyrics?: string
  lyricsImages?: {
    english?: string
    kannada?: string
  }
  
  status: SongStatus
  isActive: boolean
  uploadedBy?: string // userId of uploader
  createdAt: number // Unix timestamp
  updatedAt: number // Unix timestamp
  lastUpdatedDate: number // Unix timestamp
  
  // GSI attributes for efficient querying
  GSI1PK: string // category for category-based queries
  GSI1SK: string // createdAt timestamp as string for sorting
  GSI2PK?: string // uploadedBy for user-based queries
  GSI2SK?: string // createdAt timestamp as string for sorting
}

// DynamoDB User Item Interface
export interface DynamoUserItem {
  PK: string // userId
  SK: string // "USER"
  name: string
  email: string
  password: string // hashed
  role: UserRole
  favorites: string[] // array of songIds
  createdAt: number // Unix timestamp
  updatedAt: number // Unix timestamp
  lastLogin?: number // Unix timestamp
  
  // GSI attributes for email-based lookup
  GSI1PK: string // email
  GSI1SK: string // "USER"
}

// DynamoDB Category Item Interface
export interface DynamoCategoryItem {
  PK: string // "CATEGORY"
  SK: string // categoryName
  songCount: number
  lastUpdated: number // Unix timestamp
  isActive: boolean
}

// API Song Interface (what the frontend expects)
export interface APISong {
  _id: string
  title: string
  titleKannada?: string
  category: SongCategory
  description?: string
  tags: string[]
  songFileUrl?: string
  youtubeUrl?: string
  lyricsFileUrl?: string
  thumbnailUrl?: string
  songFileMetadata?: FileMetadata
  lyricsFileMetadata?: FileMetadata
  thumbnailFileMetadata?: FileMetadata
  youtubeMetadata?: YouTubeMetadata
  lyrics?: string
  lyricsImages?: {
    english?: string
    kannada?: string
  }
  status: SongStatus
  isActive: boolean
  createdAt: Date
  updatedAt: Date
  lastUpdatedDate: Date
}

// API User Interface (what the frontend expects)
export interface APIUser {
  _id: string
  name: string
  email: string
  role: UserRole
  favorites: string[]
  createdAt: Date
  updatedAt: Date
}

// Create Song Request Interface
export interface CreateSongRequest {
  title: string
  titleKannada?: string
  category: SongCategory
  description?: string
  tags?: string[]
  songFileUrl?: string
  youtubeUrl?: string
  lyricsFileUrl?: string
  thumbnailUrl?: string
  songFileMetadata?: FileMetadata
  lyricsFileMetadata?: FileMetadata
  thumbnailFileMetadata?: FileMetadata
  youtubeMetadata?: YouTubeMetadata
  lyrics?: string
  lyricsImages?: {
    english?: string
    kannada?: string
  }
  status?: SongStatus
  uploadedBy?: string
}

// Update Song Request Interface
export interface UpdateSongRequest {
  title?: string
  titleKannada?: string
  category?: SongCategory
  description?: string
  tags?: string[]
  songFileUrl?: string
  youtubeUrl?: string
  lyricsFileUrl?: string
  thumbnailUrl?: string
  songFileMetadata?: FileMetadata
  lyricsFileMetadata?: FileMetadata
  thumbnailFileMetadata?: FileMetadata
  youtubeMetadata?: YouTubeMetadata
  lyrics?: string
  lyricsImages?: {
    english?: string
    kannada?: string
  }
  status?: SongStatus
  isActive?: boolean
}

// Create User Request Interface
export interface CreateUserRequest {
  name: string
  email: string
  password: string
  role?: UserRole
}

// Update User Request Interface
export interface UpdateUserRequest {
  name?: string
  email?: string
  password?: string
  role?: UserRole
  favorites?: string[]
}

// Pagination Options
export interface PaginationOptions {
  limit?: number
  exclusiveStartKey?: any
  sortOrder?: 'asc' | 'desc'
}

// List Songs Options
export interface ListSongsOptions extends PaginationOptions {
  category?: string
  status?: SongStatus
  isActive?: boolean
  uploadedBy?: string
}

// Search Query Interface
export interface SearchQuery extends PaginationOptions {
  searchTerm: string
  category?: string
  status?: SongStatus
  isActive?: boolean
}

// Paginated Results Interface
export interface PaginatedResult<T> {
  items: T[]
  lastEvaluatedKey?: any
  hasMore: boolean
  totalCount?: number
}

// Category Statistics Interface
export interface CategoryStats {
  category: string
  songCount: number
  lastUpdated: Date
  isActive: boolean
}

// Validation Functions
export function validateSongCategory(category: string): category is SongCategory {
  return SONG_CATEGORIES.includes(category as SongCategory)
}

export function validateSongStatus(status: string): status is SongStatus {
  return SONG_STATUS.includes(status as SongStatus)
}

export function validateUserRole(role: string): role is UserRole {
  return USER_ROLES.includes(role as UserRole)
}

export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

export function validateYouTubeUrl(url: string): boolean {
  const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)[a-zA-Z0-9_-]{11}(&.*)?$/
  return youtubeRegex.test(url)
}

export function validateUrl(url: string): boolean {
  try {
    new URL(url)
    return true
  } catch {
    return false
  }
}

// Utility Functions
export function generateSongId(): string {
  return `song_${uuidv4()}`
}

export function generateUserId(): string {
  return `user_${uuidv4()}`
}

export function getCurrentTimestamp(): number {
  return Math.floor(Date.now() / 1000)
}

export function timestampToDate(timestamp: number): Date {
  return new Date(timestamp * 1000)
}

export function dateToTimestamp(date: Date): number {
  return Math.floor(date.getTime() / 1000)
}

// GSI Key Generation Functions
export function generateCategoryGSIKeys(category: string, createdAt: number): {
  GSI1PK: string
  GSI1SK: string
} {
  return {
    GSI1PK: `CATEGORY#${category}`,
    GSI1SK: createdAt.toString().padStart(10, '0'), // Zero-padded for proper sorting
  }
}

export function generateUserGSIKeys(userId: string, createdAt: number): {
  GSI2PK: string
  GSI2SK: string
} {
  return {
    GSI2PK: `USER#${userId}`,
    GSI2SK: createdAt.toString().padStart(10, '0'), // Zero-padded for proper sorting
  }
}

export function generateEmailGSIKeys(email: string): {
  GSI1PK: string
  GSI1SK: string
} {
  return {
    GSI1PK: `EMAIL#${email.toLowerCase()}`,
    GSI1SK: 'USER',
  }
}

// Content Validation Functions
export function validateSongContent(song: CreateSongRequest | UpdateSongRequest): {
  isValid: boolean
  errors: string[]
} {
  const errors: string[] = []
  
  // Check if at least one content type is provided
  const hasContent = !!(
    song.songFileUrl ||
    song.youtubeUrl ||
    song.lyricsFileUrl ||
    (song.lyricsImages && (song.lyricsImages.english || song.lyricsImages.kannada))
  )
  
  if (!hasContent) {
    errors.push('At least one content type is required: songFileUrl, youtubeUrl, lyricsFileUrl, or lyricsImages')
  }
  
  // Validate URLs if provided
  if (song.songFileUrl && !validateUrl(song.songFileUrl)) {
    errors.push('Invalid song file URL')
  }
  
  if (song.youtubeUrl && !validateYouTubeUrl(song.youtubeUrl)) {
    errors.push('Invalid YouTube URL')
  }
  
  if (song.lyricsFileUrl && !validateUrl(song.lyricsFileUrl)) {
    errors.push('Invalid lyrics file URL')
  }
  
  if (song.thumbnailUrl && !validateUrl(song.thumbnailUrl)) {
    errors.push('Invalid thumbnail URL')
  }
  
  // Validate legacy lyrics image URLs
  if (song.lyricsImages?.english && !validateUrl(song.lyricsImages.english)) {
    errors.push('Invalid English lyrics image URL')
  }
  
  if (song.lyricsImages?.kannada && !validateUrl(song.lyricsImages.kannada)) {
    errors.push('Invalid Kannada lyrics image URL')
  }
  
  return {
    isValid: errors.length === 0,
    errors,
  }
}

export function validateSongData(song: CreateSongRequest): {
  isValid: boolean
  errors: string[]
} {
  const errors: string[] = []
  
  // Required fields validation
  if (!song.title || song.title.trim().length === 0) {
    errors.push('Title is required')
  } else if (song.title.length > 200) {
    errors.push('Title cannot exceed 200 characters')
  }
  
  if (!song.category) {
    errors.push('Category is required')
  } else if (!validateSongCategory(song.category)) {
    errors.push('Invalid category')
  }
  
  // Optional fields validation
  if (song.titleKannada && song.titleKannada.length > 200) {
    errors.push('Kannada title cannot exceed 200 characters')
  }
  
  if (song.description && song.description.length > 1000) {
    errors.push('Description cannot exceed 1000 characters')
  }
  
  if (song.lyrics && song.lyrics.length > 10000) {
    errors.push('Lyrics cannot exceed 10000 characters')
  }
  
  if (song.status && !validateSongStatus(song.status)) {
    errors.push('Invalid status')
  }
  
  // Tags validation
  if (song.tags) {
    const invalidTags = song.tags.filter(tag => !tag.trim() || tag.length > 50)
    if (invalidTags.length > 0) {
      errors.push('Each tag must be between 1 and 50 characters')
    }
  }
  
  // Content validation
  const contentValidation = validateSongContent(song)
  errors.push(...contentValidation.errors)
  
  return {
    isValid: errors.length === 0,
    errors,
  }
}

export function validateUserData(user: CreateUserRequest): {
  isValid: boolean
  errors: string[]
} {
  const errors: string[] = []
  
  // Required fields validation
  if (!user.name || user.name.trim().length === 0) {
    errors.push('Name is required')
  } else if (user.name.length < 2) {
    errors.push('Name must be at least 2 characters long')
  } else if (user.name.length > 100) {
    errors.push('Name cannot exceed 100 characters')
  }
  
  if (!user.email || user.email.trim().length === 0) {
    errors.push('Email is required')
  } else if (!validateEmail(user.email)) {
    errors.push('Invalid email format')
  }
  
  if (!user.password || user.password.length === 0) {
    errors.push('Password is required')
  } else if (user.password.length < 6) {
    errors.push('Password must be at least 6 characters long')
  }
  
  if (user.role && !validateUserRole(user.role)) {
    errors.push('Invalid user role')
  }
  
  return {
    isValid: errors.length === 0,
    errors,
  }
}