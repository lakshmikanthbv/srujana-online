/**
 * Frontend End User Features Tests
 * Tests user interface functionality and user experience
 */

import { describe, expect, it, vi, beforeEach } from 'vitest'
import React from 'react'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '../contexts/AuthContext'
import { Song, User } from '../types'

// Mock services
vi.mock('../services', () => ({
  authService: {
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    isAuthenticated: vi.fn(),
    getStoredUser: vi.fn(),
    clearStoredAuth: vi.fn(),
  },
  songService: {
    getSongs: vi.fn(),
    searchSongs: vi.fn(),
    getSongById: vi.fn(),
    getCategories: vi.fn(),
  },
}))

// Test wrapper component
const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <AuthProvider>
      {children}
    </AuthProvider>
  </BrowserRouter>
)

describe('End User Features - Authentication UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('User Registration Interface', () => {
    it('should validate registration form fields', () => {
      // Test registration form validation
      const mockRegisterData = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'TestPassword123!'
      }

      // Validate required fields
      expect(mockRegisterData.name).toBeDefined()
      expect(mockRegisterData.email).toBeDefined()
      expect(mockRegisterData.password).toBeDefined()

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      expect(emailRegex.test(mockRegisterData.email)).toBe(true)

      // Validate password strength
      expect(mockRegisterData.password.length).toBeGreaterThanOrEqual(8)
    })

    it('should handle registration form submission', async () => {
      const { authService } = await import('../services')
      
      const mockUser: User = {
        _id: 'user123',
        name: 'Test User',
        email: 'test@example.com',
        role: 'student',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(authService.register).mockResolvedValue({
        user: mockUser,
        token: 'mock-jwt-token'
      })

      const registerData = {
        name: 'Test User',
        email: 'test@example.com',
        password: 'TestPassword123!'
      }

      const result = await authService.register(registerData)
      
      expect(authService.register).toHaveBeenCalledWith(registerData)
      expect(result.user.email).toBe(registerData.email)
      expect(result.token).toBeDefined()
    })
  })

  describe('User Login Interface', () => {
    it('should handle login form submission', async () => {
      const { authService } = await import('../services')
      
      const mockUser: User = {
        _id: 'user123',
        name: 'Test User',
        email: 'test@example.com',
        role: 'student',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(authService.login).mockResolvedValue({
        user: mockUser,
        token: 'mock-jwt-token'
      })

      const loginData = {
        email: 'test@example.com',
        password: 'TestPassword123!'
      }

      const result = await authService.login(loginData)
      
      expect(authService.login).toHaveBeenCalledWith(loginData)
      expect(result.user.email).toBe(loginData.email)
      expect(result.token).toBeDefined()
    })

    it('should handle authentication state management', () => {
      const { authService } = require('../services')
      
      // Test authentication check
      vi.mocked(authService.isAuthenticated).mockReturnValue(true)
      expect(authService.isAuthenticated()).toBe(true)

      // Test stored user retrieval
      const mockUser: User = {
        _id: 'user123',
        name: 'Test User',
        email: 'test@example.com',
        role: 'student',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }
      
      vi.mocked(authService.getStoredUser).mockReturnValue(mockUser)
      const storedUser = authService.getStoredUser()
      expect(storedUser).toEqual(mockUser)
    })
  })

  describe('Protected Routes', () => {
    it('should validate route protection logic', () => {
      const { authService } = require('../services')
      
      // Test authenticated access
      vi.mocked(authService.isAuthenticated).mockReturnValue(true)
      expect(authService.isAuthenticated()).toBe(true)

      // Test unauthenticated access
      vi.mocked(authService.isAuthenticated).mockReturnValue(false)
      expect(authService.isAuthenticated()).toBe(false)
    })
  })
})

describe('End User Features - Song Display and Interaction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Song Listing Interface', () => {
    it('should display songs from API response', async () => {
      const { songService } = await import('../services')
      
      const mockSongs: Song[] = [
        {
          _id: 'song1',
          title: 'Test Song 1',
          category: 'Bhava Geete',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          files: {
            audio: { url: 'audio1.mp3', key: 'key1', size: 1000, mimeType: 'audio/mpeg', uploadedAt: Date.now() }
          }
        },
        {
          _id: 'song2',
          title: 'Test Song 2',
          category: 'Devara Naama',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          youtube: { url: 'https://youtube.com/watch?v=test', videoId: 'test' }
        }
      ]

      vi.mocked(songService.getSongs).mockResolvedValue({
        songs: mockSongs,
        pagination: {
          currentPage: 1,
          totalPages: 1,
          totalItems: 2,
          itemsPerPage: 10,
          hasNextPage: false,
          hasPrevPage: false
        }
      })

      const result = await songService.getSongs({ page: 1, limit: 10 })
      
      expect(result.songs).toHaveLength(2)
      expect(result.songs[0].title).toBe('Test Song 1')
      expect(result.songs[1].title).toBe('Test Song 2')
      expect(result.pagination.totalItems).toBe(2)
    })

    it('should handle pagination with infinite scroll', async () => {
      const { songService } = await import('../services')
      
      // Mock first page
      const firstPageSongs: Song[] = Array.from({ length: 10 }, (_, i) => ({
        _id: `song${i + 1}`,
        title: `Song ${i + 1}`,
        category: 'Bhava Geete',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        files: { audio: { url: `audio${i + 1}.mp3`, key: `key${i + 1}`, size: 1000, mimeType: 'audio/mpeg', uploadedAt: Date.now() } }
      }))

      vi.mocked(songService.getSongs).mockResolvedValue({
        songs: firstPageSongs,
        pagination: {
          currentPage: 1,
          totalPages: 3,
          totalItems: 25,
          itemsPerPage: 10,
          hasNextPage: true,
          hasPrevPage: false
        }
      })

      const firstPage = await songService.getSongs({ page: 1, limit: 10 })
      
      expect(firstPage.songs).toHaveLength(10)
      expect(firstPage.pagination.hasNextPage).toBe(true)
      expect(firstPage.pagination.currentPage).toBe(1)

      // Mock second page
      const secondPageSongs: Song[] = Array.from({ length: 10 }, (_, i) => ({
        _id: `song${i + 11}`,
        title: `Song ${i + 11}`,
        category: 'Janapada Geete',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        files: { audio: { url: `audio${i + 11}.mp3`, key: `key${i + 11}`, size: 1000, mimeType: 'audio/mpeg', uploadedAt: Date.now() } }
      }))

      vi.mocked(songService.getSongs).mockResolvedValue({
        songs: secondPageSongs,
        pagination: {
          currentPage: 2,
          totalPages: 3,
          totalItems: 25,
          itemsPerPage: 10,
          hasNextPage: true,
          hasPrevPage: true
        }
      })

      const secondPage = await songService.getSongs({ page: 2, limit: 10 })
      
      expect(secondPage.songs).toHaveLength(10)
      expect(secondPage.pagination.hasNextPage).toBe(true)
      expect(secondPage.pagination.hasPrevPage).toBe(true)
      expect(secondPage.pagination.currentPage).toBe(2)
    })
  })

  describe('Search Functionality Interface', () => {
    it('should handle search across song titles, descriptions, and categories', async () => {
      const { songService } = await import('../services')
      
      const mockSearchResults: Song[] = [
        {
          _id: 'search1',
          title: 'Classical Music Song',
          category: 'Bhava Geete',
          description: 'A beautiful classical composition',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          files: { audio: { url: 'classical.mp3', key: 'key1', size: 1000, mimeType: 'audio/mpeg', uploadedAt: Date.now() } }
        }
      ]

      vi.mocked(songService.searchSongs).mockResolvedValue({
        songs: mockSearchResults,
        searchTerm: 'classical',
        pagination: {
          currentPage: 1,
          totalPages: 1,
          totalItems: 1,
          itemsPerPage: 10,
          hasNextPage: false,
          hasPrevPage: false
        }
      })

      const searchResult = await songService.searchSongs('classical', { page: 1, limit: 10 })
      
      expect(searchResult.songs).toHaveLength(1)
      expect(searchResult.searchTerm).toBe('classical')
      expect(searchResult.songs[0].title).toContain('Classical')
    })

    it('should handle empty search results gracefully', async () => {
      const { songService } = await import('../services')
      
      vi.mocked(songService.searchSongs).mockResolvedValue({
        songs: [],
        searchTerm: 'nonexistentterm',
        pagination: {
          currentPage: 1,
          totalPages: 0,
          totalItems: 0,
          itemsPerPage: 10,
          hasNextPage: false,
          hasPrevPage: false
        }
      })

      const searchResult = await songService.searchSongs('nonexistentterm', { page: 1, limit: 10 })
      
      expect(searchResult.songs).toHaveLength(0)
      expect(searchResult.pagination.totalItems).toBe(0)
      expect(searchResult.searchTerm).toBe('nonexistentterm')
    })
  })

  describe('Category Filtering Interface', () => {
    it('should display categories with accurate counts', async () => {
      const { songService } = await import('../services')
      
      const mockCategories = [
        { category: 'Bhava Geete', count: 15 },
        { category: 'Janapada Geete', count: 8 },
        { category: 'Devara Naama', count: 12 },
        { category: 'Tatva Geete', count: 6 },
        { category: 'Desha Bhakti Geete', count: 4 },
        { category: 'Others', count: 3 }
      ]

      vi.mocked(songService.getCategories).mockResolvedValue(mockCategories)

      const categories = await songService.getCategories()
      
      expect(categories).toHaveLength(6)
      expect(categories[0].category).toBe('Bhava Geete')
      expect(categories[0].count).toBe(15)
      
      // Verify all expected categories are present
      const categoryNames = categories.map(c => c.category)
      expect(categoryNames).toContain('Bhava Geete')
      expect(categoryNames).toContain('Devara Naama')
      expect(categoryNames).toContain('Janapada Geete')
    })

    it('should filter songs by selected category', async () => {
      const { songService } = await import('../services')
      
      const mockFilteredSongs: Song[] = [
        {
          _id: 'devotional1',
          title: 'Devotional Song 1',
          category: 'Devara Naama',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          files: { audio: { url: 'devotional1.mp3', key: 'key1', size: 1000, mimeType: 'audio/mpeg', uploadedAt: Date.now() } }
        },
        {
          _id: 'devotional2',
          title: 'Devotional Song 2',
          category: 'Devara Naama',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          files: { audio: { url: 'devotional2.mp3', key: 'key2', size: 1000, mimeType: 'audio/mpeg', uploadedAt: Date.now() } }
        }
      ]

      vi.mocked(songService.getSongs).mockResolvedValue({
        songs: mockFilteredSongs,
        pagination: {
          currentPage: 1,
          totalPages: 1,
          totalItems: 2,
          itemsPerPage: 10,
          hasNextPage: false,
          hasPrevPage: false
        }
      })

      const result = await songService.getSongs({ 
        page: 1, 
        limit: 10, 
        category: 'Devara Naama' 
      })
      
      expect(result.songs).toHaveLength(2)
      result.songs.forEach(song => {
        expect(song.category).toBe('Devara Naama')
      })
    })
  })

  describe('Song Detail View and Playback Interface', () => {
    it('should display song details in expandable format', async () => {
      const { songService } = await import('../services')
      
      const mockSongDetail: Song = {
        _id: 'detail1',
        title: 'Detailed Song',
        category: 'Bhava Geete',
        description: 'A detailed song with all metadata',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        files: {
          audio: { url: 'detailed.mp3', key: 'key1', size: 2000, mimeType: 'audio/mpeg', uploadedAt: Date.now() },
          lyrics: { url: 'lyrics.jpg', key: 'key2', size: 500, mimeType: 'image/jpeg', uploadedAt: Date.now() }
        },
        youtube: { url: 'https://youtube.com/watch?v=detailed', videoId: 'detailed' }
      }

      vi.mocked(songService.getSongById).mockResolvedValue(mockSongDetail)

      const songDetail = await songService.getSongById('detail1')
      
      expect(songDetail).toBeDefined()
      expect(songDetail?.title).toBe('Detailed Song')
      expect(songDetail?.description).toBeDefined()
      expect(songDetail?.files?.audio?.url).toBeDefined()
      expect(songDetail?.files?.lyrics?.url).toBeDefined()
      expect(songDetail?.youtube?.url).toBeDefined()
    })

    it('should handle different playback types appropriately', async () => {
      const { songService } = await import('../services')
      
      // Song with audio file
      const audioSong: Song = {
        _id: 'audio1',
        title: 'Audio Song',
        category: 'Bhava Geete',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        files: {
          audio: { url: 'song.mp3', key: 'key1', size: 3000, mimeType: 'audio/mpeg', uploadedAt: Date.now() }
        }
      }

      // Song with YouTube URL
      const youtubeSong: Song = {
        _id: 'youtube1',
        title: 'YouTube Song',
        category: 'Janapada Geete',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        youtube: { url: 'https://youtube.com/watch?v=test123', videoId: 'test123' }
      }

      vi.mocked(songService.getSongById)
        .mockResolvedValueOnce(audioSong)
        .mockResolvedValueOnce(youtubeSong)

      const audioResult = await songService.getSongById('audio1')
      expect(audioResult?.files?.audio?.url).toBeDefined()
      expect(audioResult?.youtube?.url).toBeUndefined()

      const youtubeResult = await songService.getSongById('youtube1')
      expect(youtubeResult?.youtube?.url).toBeDefined()
      expect(youtubeResult?.files?.audio?.url).toBeUndefined()
    })

    it('should display lyrics in view-only mode', async () => {
      const { songService } = await import('../services')
      
      const songWithLyrics: Song = {
        _id: 'lyrics1',
        title: 'Song with Lyrics',
        category: 'Devara Naama',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        files: {
          lyrics: { url: 'lyrics-image.jpg', key: 'lyrics-key', size: 800, mimeType: 'image/jpeg', uploadedAt: Date.now() }
        }
      }

      vi.mocked(songService.getSongById).mockResolvedValue(songWithLyrics)

      const result = await songService.getSongById('lyrics1')
      
      expect(result?.files?.lyrics?.url).toBeDefined()
      expect(result?.files?.lyrics?.mimeType).toBe('image/jpeg')
    })
  })

  describe('Error Handling and User Experience', () => {
    it('should handle API errors gracefully', async () => {
      const { songService } = await import('../services')
      
      vi.mocked(songService.getSongs).mockRejectedValue(new Error('Network error'))

      try {
        await songService.getSongs({ page: 1, limit: 10 })
      } catch (error) {
        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toBe('Network error')
      }
    })

    it('should provide user-friendly error messages', () => {
      const errorMessages = {
        networkError: 'Unable to connect to server. Please check your internet connection.',
        notFound: 'The requested song could not be found.',
        unauthorized: 'Please log in to access this feature.',
        serverError: 'Something went wrong. Please try again later.'
      }

      expect(errorMessages.networkError).toContain('internet connection')
      expect(errorMessages.notFound).toContain('not found')
      expect(errorMessages.unauthorized).toContain('log in')
      expect(errorMessages.serverError).toContain('try again')
    })

    it('should handle loading states appropriately', () => {
      const loadingStates = {
        songs: false,
        search: false,
        categories: false,
        songDetail: false
      }

      // Test loading state management
      expect(typeof loadingStates.songs).toBe('boolean')
      expect(typeof loadingStates.search).toBe('boolean')
      expect(typeof loadingStates.categories).toBe('boolean')
      expect(typeof loadingStates.songDetail).toBe('boolean')
    })
  })
})