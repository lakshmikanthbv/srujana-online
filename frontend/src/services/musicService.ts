import { ApiResponse, Song } from '../types'
import apiService from './apiService'

export interface GetSongsQuery {
  category?: string
  search?: string
  page?: number
  limit?: number
}

export interface GetSongsResponse {
  songs: Song[]
  total: number
  page: number
}

export interface SearchSongsQuery {
  query: string
  category?: string
  includeWithoutAudio?: boolean
}

export interface SearchSongsResponse {
  results: Array<{
    song: Song
    matchType: 'title' | 'artist' | 'lyrics'
  }>
}

export interface CategoryInfo {
  value: string
  label: string
  count: number
  enhancedCategories?: Array<{
    value: string
    label: string
    count: number
  }>
}

export interface CategoriesResponse {
  categories: CategoryInfo[]
  enhancedCategories: Array<{
    value: string
    label: string
    legacyValue: string
    count: number
  }>
  mapping: Record<string, string>
}

class MusicService {
  private categoriesCache: CategoryInfo[] | null = null
  private categoriesCacheTimestamp: number = 0
  private readonly CACHE_DURATION = 5 * 60 * 1000 // 5 minutes in milliseconds

  // Get songs with optional filtering and pagination
  async getSongs(query: GetSongsQuery = {}): Promise<GetSongsResponse> {
    const params = new URLSearchParams()

    if (query.category) params.append('category', query.category)
    if (query.search) params.append('search', query.search)
    if (query.page) params.append('page', query.page.toString())
    if (query.limit) params.append('limit', query.limit.toString())

    const response: ApiResponse<any> = await apiService.get(
      `/songs?${params.toString()}`
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to fetch songs')
    }

    // Transform backend response to match frontend expectations
    return {
      songs: response.data.songs || [],
      total: response.data.pagination?.totalItems || 0,
      page: response.data.pagination?.currentPage || 1,
    }
  }

  // Get a single song by ID
  async getSong(songId: string): Promise<Song> {
    const response: ApiResponse<any> = await apiService.get(`/songs/${songId}`)

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to fetch song')
    }

    // Extract song from backend response structure
    return response.data.song || response.data
  }

  // Search songs with advanced filtering
  async searchSongs(query: SearchSongsQuery): Promise<SearchSongsResponse> {
    const params = new URLSearchParams()
    params.append('q', query.query) // Backend expects 'q' parameter

    if (query.category) params.append('category', query.category)
    if (query.includeWithoutAudio !== undefined) {
      params.append('includeWithoutAudio', query.includeWithoutAudio.toString())
    }

    const response: ApiResponse<any> = await apiService.get(
      `/songs/search?${params.toString()}`
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to search songs')
    }

    // Transform backend response to match frontend expectations
    const songs = response.data.songs || []
    return {
      results: songs.map((song: Song) => ({
        song,
        matchType: 'title' as const, // Default match type, backend should provide this
      })),
    }
  }

  // Get songs by category
  async getSongsByCategory(category: string): Promise<Song[]> {
    const response = await this.getSongs({ category })
    return response.songs
  }

  // Get all categories dynamically from backend with caching
  async getCategories(): Promise<CategoryInfo[]> {
    // Check if cache is valid
    const now = Date.now()
    if (
      this.categoriesCache &&
      now - this.categoriesCacheTimestamp < this.CACHE_DURATION
    ) {
      return this.categoriesCache
    }

    try {
      const response: ApiResponse<CategoriesResponse> =
        await apiService.get('/songs/categories')

      if (!response.success || !response.data) {
        // Fallback to legacy categories if API fails
        const fallbackCategories = this.getLegacyCategories().map(cat => ({
          ...cat,
          count: 0,
        }))
        this.updateCache(fallbackCategories)
        return fallbackCategories
      }

      // Transform backend response to CategoryInfo format
      const categories: CategoryInfo[] = response.data.categories.map(
        (cat: any) => ({
          value: cat.value,
          label: cat.label,
          count: cat.count || 0,
          enhancedCategories: cat.enhancedCategories,
        })
      )

      // Sort categories alphabetically
      categories.sort((a, b) => a.label.localeCompare(b.label))

      // Update cache
      this.updateCache(categories)
      return categories
    } catch (error) {
      console.error('Failed to fetch categories:', error)
      // Fallback to legacy categories
      const fallbackCategories = this.getLegacyCategories().map(cat => ({
        ...cat,
        count: 0,
      }))
      this.updateCache(fallbackCategories)
      return fallbackCategories
    }
  }

  // Update categories cache
  private updateCache(categories: CategoryInfo[]): void {
    this.categoriesCache = categories
    this.categoriesCacheTimestamp = Date.now()
  }

  // Clear categories cache (useful for forcing refresh)
  clearCategoriesCache(): void {
    this.categoriesCache = null
    this.categoriesCacheTimestamp = 0
  }

  // Get categories with forced refresh
  async getCategoriesRefresh(): Promise<CategoryInfo[]> {
    this.clearCategoriesCache()
    return this.getCategories()
  }

  // Get legacy categories (synchronous fallback)
  getLegacyCategories(): Array<{ value: string; label: string }> {
    return [
      { value: 'Classical', label: 'Classical' },
      { value: 'Folk', label: 'Folk' },
      { value: 'Devotional', label: 'Devotional' },
    ]
  }

  // Lyrics Upload Methods
  async uploadLyrics(formData: FormData): Promise<any> {
    const response: ApiResponse<any> = await apiService.post(
      '/lyrics/upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    )

    if (!response.success) {
      throw new Error(response.error?.message || 'Failed to upload lyrics')
    }

    return response.data
  }

  // Admin Methods
  async getPendingLyricsUploads(): Promise<any[]> {
    const response: ApiResponse<any> = await apiService.get(
      '/admin/lyrics-uploads'
    )

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message || 'Failed to fetch pending uploads'
      )
    }

    return response.data.uploads || []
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
}

// Create and export a singleton instance
const musicService = new MusicService()
export default musicService
