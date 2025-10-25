import { LoginCredentials, RegisterData, User, ApiError } from '../types'
import apiService from './apiService'

interface LoginResponse {
  user: User
  token: string
}

interface RegisterResponse {
  user: User
  token: string
}

// Helper function to convert backend user data to frontend format
const normalizeUserData = (userData: any): User => {
  return {
    ...userData,
    createdAt:
      userData.createdAt instanceof Date
        ? userData.createdAt.toISOString()
        : userData.createdAt,
    updatedAt:
      userData.updatedAt instanceof Date
        ? userData.updatedAt.toISOString()
        : userData.updatedAt,
  }
}

class AuthService {
  async login(credentials: LoginCredentials): Promise<LoginResponse> {
    try {
      const response = await apiService.post<LoginResponse>(
        '/auth/login',
        credentials
      )

      if (!response.success || !response.data) {
        const errorMessage = response.error?.message || 'Login failed'
        const apiError: ApiError = {
          message: errorMessage,
          code: response.error?.code || 'LOGIN_FAILED',
          status: 400,
        }
        throw apiError
      }

      // Normalize user data to ensure consistent date formats
      const normalizedData = {
        ...response.data,
        user: normalizeUserData(response.data.user),
      }

      return normalizedData
    } catch (error: any) {
      console.error('AuthService login error:', error)

      // If it's already an ApiError, re-throw it
      if (error.code && error.message) {
        throw error
      }

      // Handle network errors and other unexpected errors
      const apiError: ApiError = {
        message:
          error.message ||
          'Network error occurred. Please check your connection and try again.',
        code: 'NETWORK_ERROR',
        status: error.status || 500,
      }
      throw apiError
    }
  }

  async register(userData: RegisterData): Promise<RegisterResponse> {
    try {
      const response = await apiService.post<RegisterResponse>(
        '/auth/register',
        userData
      )

      if (!response.success || !response.data) {
        const errorMessage = response.error?.message || 'Registration failed'
        const apiError: ApiError = {
          message: errorMessage,
          code: response.error?.code || 'REGISTRATION_FAILED',
          status: 400,
          details: response.error?.details,
        }
        throw apiError
      }

      // Normalize user data to ensure consistent date formats
      const normalizedData = {
        ...response.data,
        user: normalizeUserData(response.data.user),
      }

      return normalizedData
    } catch (error: any) {
      console.error('AuthService register error:', error)

      // If it's already an ApiError, re-throw it
      if (error.code && error.message) {
        throw error
      }

      // Handle specific error cases
      if (error.status === 400 && error.message?.includes('email')) {
        const apiError: ApiError = {
          message:
            'An account with this email already exists. Please use a different email or try logging in.',
          code: 'USER_EXISTS',
          status: 400,
        }
        throw apiError
      }

      // Handle network errors and other unexpected errors
      const apiError: ApiError = {
        message:
          error.message ||
          'Network error occurred. Please check your connection and try again.',
        code: 'NETWORK_ERROR',
        status: error.status || 500,
      }
      throw apiError
    }
  }

  async logout(): Promise<void> {
    try {
      // Call logout endpoint to invalidate token on server (optional)
      await apiService.post('/auth/logout')
    } catch (error) {
      // Don't throw error for logout - we'll clear local data anyway
      console.warn('AuthService logout error:', error)
    }
  }

  async refreshToken(): Promise<LoginResponse> {
    try {
      const response = await apiService.post<LoginResponse>('/auth/refresh')

      if (!response.success || !response.data) {
        const apiError: ApiError = {
          message:
            response.error?.message || 'Session expired. Please log in again.',
          code: response.error?.code || 'TOKEN_REFRESH_FAILED',
          status: 401,
        }
        throw apiError
      }

      // Normalize user data to ensure consistent date formats
      const normalizedData = {
        ...response.data,
        user: normalizeUserData(response.data.user),
      }

      return normalizedData
    } catch (error: any) {
      console.error('AuthService refresh token error:', error)

      // If it's already an ApiError, re-throw it
      if (error.code && error.message) {
        throw error
      }

      const apiError: ApiError = {
        message: 'Session expired. Please log in again.',
        code: 'TOKEN_REFRESH_FAILED',
        status: 401,
      }
      throw apiError
    }
  }

  async getCurrentUser(): Promise<User> {
    try {
      const response = await apiService.get<User>('/auth/me')

      if (!response.success || !response.data) {
        const apiError: ApiError = {
          message: response.error?.message || 'Failed to get user information',
          code: response.error?.code || 'USER_FETCH_FAILED',
          status: 400,
        }
        throw apiError
      }

      // Normalize user data to ensure consistent date formats
      return normalizeUserData(response.data)
    } catch (error: any) {
      console.error('AuthService getCurrentUser error:', error)

      // If it's already an ApiError, re-throw it
      if (error.code && error.message) {
        throw error
      }

      const apiError: ApiError = {
        message: 'Failed to get user information. Please try again.',
        code: 'USER_FETCH_FAILED',
        status: error.status || 500,
      }
      throw apiError
    }
  }

  // Helper method to check if user is authenticated
  isAuthenticated(): boolean {
    const token = localStorage.getItem('authToken')
    const userData = localStorage.getItem('userData')
    return !!(token && userData)
  }

  // Helper method to get stored user data
  getStoredUser(): User | null {
    try {
      const userData = localStorage.getItem('userData')
      return userData ? JSON.parse(userData) : null
    } catch (error) {
      console.error('Error parsing stored user data:', error)
      return null
    }
  }

  // Helper method to get stored token
  getStoredToken(): string | null {
    return localStorage.getItem('authToken')
  }

  // Helper method to clear stored auth data
  clearStoredAuth(): void {
    localStorage.removeItem('authToken')
    localStorage.removeItem('userData')
  }

  // Helper method to store auth data
  storeAuthData(user: User, token: string): void {
    localStorage.setItem('authToken', token)
    localStorage.setItem('userData', JSON.stringify(user))
  }
}

// Create and export a singleton instance
const authService = new AuthService()
export default authService
