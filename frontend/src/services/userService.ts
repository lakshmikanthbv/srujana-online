import apiService from './apiService'
import { User, ApiResponse } from '../types'

export interface UpdateProfileRequest {
  name?: string
  email?: string
}

class UserService {
  // Get user profile
  async getProfile(): Promise<User> {
    const response: ApiResponse<any> = await apiService.get('/users/profile')

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to fetch profile')
    }

    return response.data.user || response.data
  }

  // Update user profile
  async updateProfile(data: UpdateProfileRequest): Promise<User> {
    const response: ApiResponse<any> = await apiService.put(
      '/users/profile',
      data
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to update profile')
    }

    return response.data.user || response.data
  }

  // Get user favorites
  async getFavorites(): Promise<string[]> {
    const response: ApiResponse<any> = await apiService.get('/users/favorites')

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to fetch favorites')
    }

    // Backend returns populated song objects, we need just the IDs
    const favorites = response.data.favorites || []
    return favorites.map((fav: any) =>
      typeof fav === 'string' ? fav : fav._id
    )
  }

  // Add song to favorites
  async addToFavorites(songId: string): Promise<string[]> {
    const response: ApiResponse<any> = await apiService.post(
      `/users/favorites/${songId}`
    )

    if (!response.success || !response.data) {
      throw new Error(response.error?.message || 'Failed to add to favorites')
    }

    return response.data.favorites || []
  }

  // Remove song from favorites
  async removeFromFavorites(songId: string): Promise<string[]> {
    const response: ApiResponse<any> = await apiService.delete(
      `/users/favorites/${songId}`
    )

    if (!response.success || !response.data) {
      throw new Error(
        response.error?.message || 'Failed to remove from favorites'
      )
    }

    return response.data.favorites || []
  }

  // Toggle favorite status
  async toggleFavorite(songId: string, isFavorite: boolean): Promise<string[]> {
    if (isFavorite) {
      return this.removeFromFavorites(songId)
    } else {
      return this.addToFavorites(songId)
    }
  }
}

// Create and export a singleton instance
const userService = new UserService()
export default userService
