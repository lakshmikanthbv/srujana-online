import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { config } from '../config/environment'
import { ApiResponse, ApiError } from '../types'

class ApiService {
  private api: AxiosInstance

  constructor() {
    this.api = axios.create({
      baseURL: config.apiBaseUrl,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    })

    this.setupInterceptors()
  }

  private setupInterceptors(): void {
    // Request interceptor to add auth token
    this.api.interceptors.request.use(
      config => {
        const token = localStorage.getItem('authToken')
        if (token) {
          config.headers.Authorization = `Bearer ${token}`
        }
        return config
      },
      error => {
        return Promise.reject(error)
      }
    )

    // Response interceptor for error handling
    this.api.interceptors.response.use(
      (response: AxiosResponse) => {
        return response
      },
      error => {
        // Handle network errors (no response)
        if (!error.response) {
          const networkError: ApiError = {
            message:
              'Network error. Please check your internet connection and try again.',
            code: 'NETWORK_ERROR',
            status: 0,
          }
          return Promise.reject(networkError)
        }

        // Handle common error scenarios
        if (error.response?.status === 401) {
          // Unauthorized - clear auth data and redirect to login
          localStorage.removeItem('authToken')
          localStorage.removeItem('userData')

          const authError: ApiError = {
            message: 'Your session has expired. Please log in again.',
            code: 'UNAUTHORIZED',
            status: 401,
          }

          // Only redirect if not already on login page
          if (!window.location.pathname.includes('/login')) {
            window.location.href = '/login'
          }

          return Promise.reject(authError)
        }

        // Handle server errors (5xx)
        if (error.response?.status >= 500) {
          const serverError: ApiError = {
            message: 'Server error occurred. Please try again later.',
            code: 'SERVER_ERROR',
            status: error.response.status,
          }
          return Promise.reject(serverError)
        }

        // Transform error to a consistent format
        const apiError: ApiError = {
          message:
            error.response?.data?.error?.message ||
            error.response?.data?.message ||
            error.message ||
            'An unexpected error occurred',
          code: error.response?.data?.error?.code || 'API_ERROR',
          status: error.response?.status || 500,
          details: error.response?.data?.error?.details,
        }

        return Promise.reject(apiError)
      }
    )
  }

  // Generic request methods
  async get<T>(
    url: string,
    config?: AxiosRequestConfig
  ): Promise<ApiResponse<T>> {
    const response = await this.api.get(url, config)
    return response.data
  }

  async post<T>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<ApiResponse<T>> {
    const response = await this.api.post(url, data, config)
    return response.data
  }

  async put<T>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<ApiResponse<T>> {
    const response = await this.api.put(url, data, config)
    return response.data
  }

  async delete<T>(
    url: string,
    config?: AxiosRequestConfig
  ): Promise<ApiResponse<T>> {
    const response = await this.api.delete(url, config)
    return response.data
  }

  async patch<T>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<ApiResponse<T>> {
    const response = await this.api.patch(url, data, config)
    return response.data
  }

  // File upload method
  async uploadFile<T>(
    url: string,
    formData: FormData,
    config?: AxiosRequestConfig
  ): Promise<ApiResponse<T>> {
    const response = await this.api.post(url, formData, {
      ...config,
      headers: {
        ...config?.headers,
        'Content-Type': 'multipart/form-data',
      },
    })
    return response.data
  }

  // Method to update base URL (useful for different environments)
  updateBaseURL(newBaseURL: string): void {
    this.api.defaults.baseURL = newBaseURL
  }

  // Method to get current base URL
  getBaseURL(): string {
    return this.api.defaults.baseURL || ''
  }
}

// Create and export a singleton instance
const apiService = new ApiService()
export default apiService
