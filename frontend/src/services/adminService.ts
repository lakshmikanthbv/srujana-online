import { ApiResponse, LyricsUpload, Song } from '../types'
import apiService from './apiService'

export interface CreateSongRequest {
  title: string
  artist: string
  category: 'Classical' | 'Folk' | 'Devotional'
  lyrics: string
  audioUrl?: string
  duration?: number
}

export interface CreateEnhancedSongRequest {
  title: string
  titleKannada?: string
  category:
    | 'Bhava Geete'
    | 'Janapada Geete'
    | 'Devara Naama'
    | 'Tatva Geete'
    | 'Desha Bhakti Geete'
    | 'Others'
  description?: string
  tags?: string[]
  youtubeUrl?: string
  songFile?: File
  lyricsFile?: File
  thumbnailFile?: File
}

export interface UpdateSongRequest {
  title?: string
  artist?: string
  category?: 'Classical' | 'Folk' | 'Devotional'
  lyrics?: string
  audioUrl?: string
  duration?: number
}

export interface AdminSongsQuery {
  category?: string
  search?: string
  page?: number
  limit?: number
  includeInactive?: boolean
}

export interface AdminSongsResponse {
  songs: Song[]
  pagination: {
    currentPage: number
    totalPages: number
    totalItems: number
    itemsPerPage: number
    hasNextPage: boolean
    hasPrevPage: boolean
  }
}

export interface LyricsUploadsQuery {
  status?: 'pending' | 'approved' | 'rejected'
  page?: number
  limit?: number
}

export interface LyricsUploadsResponse {
  uploads: LyricsUpload[]
  pagination: {
    page: number
    limit: number
    total: number
    pages: number
  }
}

export interface BatchActionRequest {
  uploadIds: string[]
  action: 'approve' | 'reject'
  rejectionReason?: string
}

export interface BatchActionResponse {
  processed: number
  errors: string[]
  updatedSongs: Song[]
}

class AdminService {
  // Song Management
  async getAllSongs(query: AdminSongsQuery = {}): Promise<AdminSongsResponse> {
    const params = new URLSearchParams()

    if (query.category) params.append('category', query.category)
    if (query.search) params.append('search', query.search)
    if (query.page) params.append('page', query.page.toString())
    if (query.limit) params.append('limit', query.limit.toString())
    if (query.includeInactive)
      params.append('includeInactive', query.includeInactive.toString())

    const response: ApiResponse<any> = await apiService.get(
      `/songs/admin/all?${params.toString()}`
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to fetch songs')
    }

    return {
      songs: response.data.songs || [],
      pagination: response.data.pagination || {
        currentPage: 1,
        totalPages: 1,
        totalItems: 0,
        itemsPerPage: 20,
        hasNextPage: false,
        hasPrevPage: false,
      },
    }
  }

  async createSong(songData: CreateSongRequest): Promise<Song> {
    const response: ApiResponse<any> = await apiService.post(
      '/songs/admin',
      songData
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to create song')
    }

    return response.data.song || response.data
  }

  async createEnhancedSong(songData: CreateEnhancedSongRequest): Promise<Song> {
    const formData = new FormData()

    // Add text fields
    formData.append('title', songData.title)
    if (songData.titleKannada)
      formData.append('titleKannada', songData.titleKannada)
    formData.append('category', songData.category)
    if (songData.description)
      formData.append('description', songData.description)
    if (songData.tags && songData.tags.length > 0) {
      formData.append('tags', JSON.stringify(songData.tags))
    }
    if (songData.youtubeUrl) formData.append('youtubeUrl', songData.youtubeUrl)

    // Add files
    if (songData.songFile) formData.append('songFile', songData.songFile)
    if (songData.lyricsFile) formData.append('lyricsFile', songData.lyricsFile)
    if (songData.thumbnailFile)
      formData.append('thumbnailFile', songData.thumbnailFile)

    const response: ApiResponse<any> = await apiService.post(
      '/songs/admin/enhanced',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    )

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message || 'Failed to create enhanced song'
      )
    }

    return response.data.song || response.data
  }

  async validateYouTubeUrl(
    url: string
  ): Promise<{ isValid: boolean; metadata?: any }> {
    const response: ApiResponse<any> = await apiService.post(
      '/songs/youtube/validate',
      { url }
    )

    if (!response.success) {
      return { isValid: false }
    }

    return {
      isValid: true,
      metadata: response.data?.metadata,
    }
  }

  async updateSong(songId: string, songData: UpdateSongRequest): Promise<Song> {
    const response: ApiResponse<any> = await apiService.put(
      `/songs/admin/${songId}`,
      songData
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to update song')
    }

    return response.data.song || response.data
  }

  async deleteSong(songId: string): Promise<Song> {
    const response: ApiResponse<any> = await apiService.delete(
      `/songs/admin/${songId}`
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to delete song')
    }

    return response.data.song || response.data
  }

  async toggleSongStatus(songId: string): Promise<Song> {
    const response: ApiResponse<any> = await apiService.patch(
      `/songs/admin/${songId}/toggle-status`
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to toggle song status')
    }

    return response.data.song || response.data
  }

  // Lyrics Upload Management
  async getLyricsUploads(
    query: LyricsUploadsQuery = {}
  ): Promise<LyricsUploadsResponse> {
    const params = new URLSearchParams()

    if (query.status) params.append('status', query.status)
    if (query.page) params.append('page', query.page.toString())
    if (query.limit) params.append('limit', query.limit.toString())

    const response: ApiResponse<any> = await apiService.get(
      `/admin/lyrics-uploads?${params.toString()}`
    )

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message || 'Failed to fetch lyrics uploads'
      )
    }

    return {
      uploads: response.data.uploads || [],
      pagination: response.data.pagination || {
        page: 1,
        limit: 50,
        total: 0,
        pages: 1,
      },
    }
  }

  async approveLyricsUpload(
    uploadId: string,
    approved: boolean,
    rejectionReason?: string
  ): Promise<any> {
    const response: ApiResponse<any> = await apiService.put(
      `/admin/lyrics-uploads/${uploadId}/approve`,
      {
        approved,
        rejectionReason,
      }
    )

    if (!response.success) {
      throw new Error(response.error?.message || 'Failed to process approval')
    }

    return response.data
  }

  async batchProcessUploads(
    batchData: BatchActionRequest
  ): Promise<BatchActionResponse> {
    const response: ApiResponse<any> = await apiService.post(
      '/admin/lyrics-uploads/batch-action',
      batchData
    )

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message || 'Failed to process batch action'
      )
    }

    return response.data
  }

  async getSongLyricsUploads(songTitle: string): Promise<LyricsUpload[]> {
    const response: ApiResponse<any> = await apiService.get(
      `/admin/lyrics-uploads/song/${encodeURIComponent(songTitle)}`
    )

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message || 'Failed to fetch song lyrics uploads'
      )
    }

    return response.data.uploads || []
  }

  async replaceLyrics(approvedUploadId: string, file: File): Promise<any> {
    const formData = new FormData()
    formData.append('file', file)

    const response: ApiResponse<any> = await apiService.post(
      `/admin/lyrics-uploads/replace/${approvedUploadId}`,
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    )

    if (!response.success) {
      throw new Error(response.error?.message || 'Failed to replace lyrics')
    }

    return response.data
  }

  // Dashboard Statistics
  async getDashboardStats(): Promise<{
    totalSongs: number
    activeSongs: number
    inactiveSongs: number
    totalUsers: number
  }> {
    try {
      // Call the statistics endpoint with correct path
      const response: ApiResponse<{
        totalSongs: number
        activeSongs: number
        totalUsers: number
        categoryStats: Array<{ category: string; count: number }>
        lastUpdated: Date
      }> = await apiService.get('/api/admin/statistics')

      if (!response.success || !response.data) {
        throw new Error(response.error?.message || 'Failed to fetch statistics')
      }

      const stats = response.data

      return {
        totalSongs: stats.totalSongs,
        activeSongs: stats.activeSongs,
        inactiveSongs: Math.max(0, stats.totalSongs - stats.activeSongs),
        totalUsers: stats.totalUsers,
      }
    } catch (error) {
      console.error('Failed to fetch dashboard stats:', error)
      return {
        totalSongs: 0,
        activeSongs: 0,
        inactiveSongs: 0,
        totalUsers: 0,
      }
    }
  }
}

// Create and export a singleton instance
const adminService = new AdminService()
export default adminService
