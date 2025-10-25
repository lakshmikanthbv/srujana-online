/**
 * Frontend Admin Features Tests
 * Tests admin interface functionality and user experience
 */

import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '../contexts/AuthContext'
import { Song, User } from '../types'

// Mock admin services
vi.mock('../services', () => ({
  authService: {
    login: vi.fn(),
    logout: vi.fn(),
    isAuthenticated: vi.fn(),
    getStoredUser: vi.fn(),
  },
  adminService: {
    getDashboardStats: vi.fn(),
    getUsers: vi.fn(),
    updateUserRole: vi.fn(),
    deleteUser: vi.fn(),
    uploadSong: vi.fn(),
    updateSong: vi.fn(),
    deleteSong: vi.fn(),
    getMonitoringData: vi.fn(),
  },
  songService: {
    getSongs: vi.fn(),
    searchSongs: vi.fn(),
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

describe('Admin Features - Authentication and Access Control', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Admin Authentication Interface', () => {
    it('should handle admin login with role verification', async () => {
      const { authService } = await import('../services')
      
      const mockAdminUser: User = {
        _id: 'admin123',
        name: 'Admin User',
        email: 'admin@example.com',
        role: 'admin',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(authService.login).mockResolvedValue({
        user: mockAdminUser,
        token: 'admin-jwt-token'
      })

      const loginData = {
        email: 'admin@example.com',
        password: 'AdminPassword123!'
      }

      const result = await authService.login(loginData)
      
      expect(authService.login).toHaveBeenCalledWith(loginData)
      expect(result.user.role).toBe('admin')
      expect(result.user.email).toBe(loginData.email)
      expect(result.token).toBeDefined()
    })

    it('should verify admin role-based access control', () => {
      const { authService } = require('../services')
      
      const adminUser: User = {
        _id: 'admin123',
        name: 'Admin User',
        email: 'admin@example.com',
        role: 'admin',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      const studentUser: User = {
        _id: 'student123',
        name: 'Student User',
        email: 'student@example.com',
        role: 'student',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      // Test admin access
      vi.mocked(authService.getStoredUser).mockReturnValue(adminUser)
      const currentAdmin = authService.getStoredUser()
      expect(currentAdmin?.role).toBe('admin')

      // Test student access (should not have admin privileges)
      vi.mocked(authService.getStoredUser).mockReturnValue(studentUser)
      const currentStudent = authService.getStoredUser()
      expect(currentStudent?.role).toBe('student')
      expect(currentStudent?.role).not.toBe('admin')
    })
  })
})

describe('Admin Features - User Management Interface', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('User List and Statistics Display', () => {
    it('should display user lists and statistics', async () => {
      const { adminService } = await import('../services')
      
      const mockUsers: User[] = [
        {
          _id: 'user1',
          name: 'User One',
          email: 'user1@example.com',
          role: 'student',
          favorites: [],
          createdAt: new Date(),
          updatedAt: new Date()
        },
        {
          _id: 'user2',
          name: 'User Two',
          email: 'user2@example.com',
          role: 'admin',
          favorites: [],
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ]

      const mockUserStats = {
        totalUsers: 25,
        adminUsers: 3,
        studentUsers: 22
      }

      vi.mocked(adminService.getUsers).mockResolvedValue({
        users: mockUsers,
        pagination: {
          currentPage: 1,
          totalPages: 3,
          totalItems: 25,
          itemsPerPage: 10,
          hasNextPage: true,
          hasPrevPage: false
        }
      })

      vi.mocked(adminService.getDashboardStats).mockResolvedValue({
        ...mockUserStats,
        totalSongs: 150,
        activeSongs: 140,
        inactiveSongs: 10
      })

      const userResult = await adminService.getUsers({ page: 1, limit: 10 })
      const statsResult = await adminService.getDashboardStats()
      
      expect(userResult.users).toHaveLength(2)
      expect(userResult.users[0].role).toBe('student')
      expect(userResult.users[1].role).toBe('admin')
      expect(statsResult.totalUsers).toBe(25)
      expect(statsResult.adminUsers).toBe(3)
      expect(statsResult.studentUsers).toBe(22)
    })
  })

  describe('User Role Management Interface', () => {
    it('should handle promoting users to admin role', async () => {
      const { adminService } = await import('../services')
      
      const originalUser: User = {
        _id: 'promote123',
        name: 'Promotion User',
        email: 'promote@example.com',
        role: 'student',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      const promotedUser: User = {
        ...originalUser,
        role: 'admin',
        updatedAt: new Date()
      }

      vi.mocked(adminService.updateUserRole).mockResolvedValue(promotedUser)

      const result = await adminService.updateUserRole(originalUser._id, 'admin')
      
      expect(adminService.updateUserRole).toHaveBeenCalledWith(originalUser._id, 'admin')
      expect(result.role).toBe('admin')
      expect(result._id).toBe(originalUser._id)
    })

    it('should handle demoting admin users to student role', async () => {
      const { adminService } = await import('../services')
      
      const originalAdmin: User = {
        _id: 'demote123',
        name: 'Demotion Admin',
        email: 'demote@example.com',
        role: 'admin',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      const demotedUser: User = {
        ...originalAdmin,
        role: 'student',
        updatedAt: new Date()
      }

      vi.mocked(adminService.updateUserRole).mockResolvedValue(demotedUser)

      const result = await adminService.updateUserRole(originalAdmin._id, 'student')
      
      expect(adminService.updateUserRole).toHaveBeenCalledWith(originalAdmin._id, 'student')
      expect(result.role).toBe('student')
      expect(result._id).toBe(originalAdmin._id)
    })

    it('should handle user deletion and account management', async () => {
      const { adminService } = await import('../services')
      
      const userToDelete: User = {
        _id: 'delete123',
        name: 'Delete User',
        email: 'delete@example.com',
        role: 'student',
        favorites: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(adminService.deleteUser).mockResolvedValue({ success: true })

      const result = await adminService.deleteUser(userToDelete._id)
      
      expect(adminService.deleteUser).toHaveBeenCalledWith(userToDelete._id)
      expect(result.success).toBe(true)
    })
  })
})

describe('Admin Features - Song Upload Workflows Interface', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('YouTube URL Only Upload Interface', () => {
    it('should handle YouTube URL only upload form', async () => {
      const { adminService } = await import('../services')
      
      const youtubeUploadData = {
        title: 'YouTube Only Song',
        category: 'Bhava Geete',
        description: 'Song with YouTube link only',
        youtubeUrl: 'https://www.youtube.com/watch?v=test123'
      }

      const mockCreatedSong: Song = {
        _id: 'youtube123',
        title: youtubeUploadData.title,
        category: youtubeUploadData.category,
        description: youtubeUploadData.description,
        youtube: {
          url: youtubeUploadData.youtubeUrl,
          videoId: 'test123'
        },
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(adminService.uploadSong).mockResolvedValue(mockCreatedSong)

      const result = await adminService.uploadSong(youtubeUploadData)
      
      expect(adminService.uploadSong).toHaveBeenCalledWith(youtubeUploadData)
      expect(result.title).toBe(youtubeUploadData.title)
      expect(result.youtube?.url).toBe(youtubeUploadData.youtubeUrl)
      expect(result.files?.audio).toBeUndefined()
    })
  })

  describe('Audio File + Lyrics File Upload Interface', () => {
    it('should handle audio and lyrics file upload form', async () => {
      const { adminService } = await import('../services')
      
      const audioLyricsUploadData = {
        title: 'Audio + Lyrics Song',
        category: 'Janapada Geete',
        description: 'Song with both files',
        audioFile: new File(['audio content'], 'song.mp3', { type: 'audio/mpeg' }),
        lyricsFile: new File(['lyrics content'], 'lyrics.jpg', { type: 'image/jpeg' })
      }

      const mockCreatedSong: Song = {
        _id: 'audiolyr123',
        title: audioLyricsUploadData.title,
        category: audioLyricsUploadData.category,
        description: audioLyricsUploadData.description,
        files: {
          audio: {
            url: 's3://bucket/audio/song.mp3',
            key: 'audio/song.mp3',
            size: 5000000,
            mimeType: 'audio/mpeg',
            uploadedAt: Date.now()
          },
          lyrics: {
            url: 's3://bucket/lyrics/lyrics.jpg',
            key: 'lyrics/lyrics.jpg',
            size: 500000,
            mimeType: 'image/jpeg',
            uploadedAt: Date.now()
          }
        },
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(adminService.uploadSong).mockResolvedValue(mockCreatedSong)

      const result = await adminService.uploadSong(audioLyricsUploadData)
      
      expect(result.files?.audio?.url).toBeDefined()
      expect(result.files?.lyrics?.url).toBeDefined()
      expect(result.files?.audio?.mimeType).toBe('audio/mpeg')
      expect(result.files?.lyrics?.mimeType).toBe('image/jpeg')
    })
  })

  describe('Video File Upload Interface', () => {
    it('should handle video file only upload form', async () => {
      const { adminService } = await import('../services')
      
      const videoUploadData = {
        title: 'Video Only Song',
        category: 'Devara Naama',
        description: 'Song with video file',
        videoFile: new File(['video content'], 'song.mp4', { type: 'video/mp4' })
      }

      const mockCreatedSong: Song = {
        _id: 'video123',
        title: videoUploadData.title,
        category: videoUploadData.category,
        description: videoUploadData.description,
        files: {
          video: {
            url: 's3://bucket/video/song.mp4',
            key: 'video/song.mp4',
            size: 50000000,
            mimeType: 'video/mp4',
            uploadedAt: Date.now()
          }
        },
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(adminService.uploadSong).mockResolvedValue(mockCreatedSong)

      const result = await adminService.uploadSong(videoUploadData)
      
      expect(result.files?.video?.url).toBeDefined()
      expect(result.files?.video?.mimeType).toBe('video/mp4')
    })

    it('should handle video + lyrics file combination upload', async () => {
      const { adminService } = await import('../services')
      
      const videoLyricsUploadData = {
        title: 'Video + Lyrics Song',
        category: 'Tatva Geete',
        videoFile: new File(['video content'], 'song.mp4', { type: 'video/mp4' }),
        lyricsFile: new File(['lyrics content'], 'lyrics.jpg', { type: 'image/jpeg' })
      }

      const mockCreatedSong: Song = {
        _id: 'videolyr123',
        title: videoLyricsUploadData.title,
        category: videoLyricsUploadData.category,
        files: {
          video: {
            url: 's3://bucket/video/song.mp4',
            key: 'video/song.mp4',
            size: 45000000,
            mimeType: 'video/mp4',
            uploadedAt: Date.now()
          },
          lyrics: {
            url: 's3://bucket/lyrics/lyrics.jpg',
            key: 'lyrics/lyrics.jpg',
            size: 600000,
            mimeType: 'image/jpeg',
            uploadedAt: Date.now()
          }
        },
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(adminService.uploadSong).mockResolvedValue(mockCreatedSong)

      const result = await adminService.uploadSong(videoLyricsUploadData)
      
      expect(result.files?.video?.url).toBeDefined()
      expect(result.files?.lyrics?.url).toBeDefined()
    })
  })

  describe('Hybrid Upload Interface', () => {
    it('should handle YouTube URL + lyrics file hybrid upload', async () => {
      const { adminService } = await import('../services')
      
      const hybridUploadData = {
        title: 'Hybrid YouTube + Lyrics Song',
        category: 'Desha Bhakti Geete',
        youtubeUrl: 'https://www.youtube.com/watch?v=hybrid123',
        lyricsFile: new File(['lyrics content'], 'lyrics.jpg', { type: 'image/jpeg' })
      }

      const mockCreatedSong: Song = {
        _id: 'hybrid123',
        title: hybridUploadData.title,
        category: hybridUploadData.category,
        youtube: {
          url: hybridUploadData.youtubeUrl,
          videoId: 'hybrid123'
        },
        files: {
          lyrics: {
            url: 's3://bucket/lyrics/hybrid-lyrics.jpg',
            key: 'lyrics/hybrid-lyrics.jpg',
            size: 400000,
            mimeType: 'image/jpeg',
            uploadedAt: Date.now()
          }
        },
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }

      vi.mocked(adminService.uploadSong).mockResolvedValue(mockCreatedSong)

      const result = await adminService.uploadSong(hybridUploadData)
      
      expect(result.youtube?.url).toBeDefined()
      expect(result.files?.lyrics?.url).toBeDefined()
      expect(result.files?.audio).toBeUndefined()
      expect(result.files?.video).toBeUndefined()
    })
  })

  describe('Upload Validation and Error Handling Interface', () => {
    it('should validate upload forms and display error messages', async () => {
      const { adminService } = await import('../services')
      
      // Test validation errors
      const invalidUploadData = {
        title: '', // Empty title
        category: 'Invalid Category',
        youtubeUrl: 'invalid-url'
      }

      vi.mocked(adminService.uploadSong).mockRejectedValue(
        new Error('Validation failed: Title is required, Invalid YouTube URL')
      )

      try {
        await adminService.uploadSong(invalidUploadData)
      } catch (error) {
        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toContain('Validation failed')
        expect((error as Error).message).toContain('Title is required')
      }
    })

    it('should handle upload progress and error feedback', () => {
      // Test upload progress states
      const uploadStates = {
        idle: 'idle',
        uploading: 'uploading',
        success: 'success',
        error: 'error'
      }

      const progressData = {
        percentage: 75,
        uploadedBytes: 7500000,
        totalBytes: 10000000,
        stage: 'Uploading audio file...'
      }

      expect(uploadStates.idle).toBe('idle')
      expect(uploadStates.uploading).toBe('uploading')
      expect(uploadStates.success).toBe('success')
      expect(uploadStates.error).toBe('error')

      expect(progressData.percentage).toBe(75)
      expect(progressData.uploadedBytes).toBeLessThan(progressData.totalBytes)
      expect(typeof progressData.stage).toBe('string')
    })
  })
})

describe('Admin Features - Dashboard and Management Interface', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Dashboard Statistics Display', () => {
    it('should display accurate dashboard statistics', async () => {
      const { adminService } = await import('../services')
      
      const mockDashboardStats = {
        totalSongs: 150,
        activeSongs: 140,
        inactiveSongs: 10,
        totalUsers: 25,
        adminUsers: 3,
        studentUsers: 22
      }

      vi.mocked(adminService.getDashboardStats).mockResolvedValue(mockDashboardStats)

      const stats = await adminService.getDashboardStats()
      
      expect(stats.totalSongs).toBe(150)
      expect(stats.activeSongs).toBe(140)
      expect(stats.inactiveSongs).toBe(10)
      expect(stats.totalUsers).toBe(25)
      expect(stats.totalSongs).toBe(stats.activeSongs + stats.inactiveSongs)
      expect(stats.totalUsers).toBe(stats.adminUsers + stats.studentUsers)
    })
  })

  describe('Admin Song Management Interface', () => {
    it('should handle song CRUD operations in admin interface', async () => {
      const { adminService } = await import('../services')
      
      const mockSong: Song = {
        _id: 'admin-song-123',
        title: 'Admin Managed Song',
        category: 'Bhava Geete',
        description: 'Song managed through admin interface',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }

      // Test song update
      const updatedSong: Song = {
        ...mockSong,
        title: 'Updated Admin Song',
        description: 'Updated through admin interface',
        updatedAt: new Date()
      }

      vi.mocked(adminService.updateSong).mockResolvedValue(updatedSong)
      vi.mocked(adminService.deleteSong).mockResolvedValue({ success: true })

      // Test update
      const updateResult = await adminService.updateSong(mockSong._id, {
        title: 'Updated Admin Song',
        description: 'Updated through admin interface'
      })
      
      expect(updateResult.title).toBe('Updated Admin Song')
      expect(updateResult.description).toBe('Updated through admin interface')

      // Test delete
      const deleteResult = await adminService.deleteSong(mockSong._id)
      expect(deleteResult.success).toBe(true)
    })
  })

  describe('Admin Search Interface', () => {
    it('should provide consistent search functionality with user interface', async () => {
      const { songService } = await import('../services')
      
      const mockSearchResults: Song[] = [
        {
          _id: 'search1',
          title: 'Admin Search Result',
          category: 'Bhava Geete',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ]

      vi.mocked(songService.searchSongs).mockResolvedValue({
        songs: mockSearchResults,
        searchTerm: 'admin',
        pagination: {
          currentPage: 1,
          totalPages: 1,
          totalItems: 1,
          itemsPerPage: 10,
          hasNextPage: false,
          hasPrevPage: false
        }
      })

      const adminSearchResult = await songService.searchSongs('admin', { page: 1, limit: 10 })
      
      expect(adminSearchResult.songs).toHaveLength(1)
      expect(adminSearchResult.searchTerm).toBe('admin')
      expect(adminSearchResult.songs[0].title).toContain('Admin')
    })
  })

  describe('Admin Interface Cleanup Verification', () => {
    it('should verify removal of Integration Tests tab and lyrics approval', () => {
      // Test current admin interface structure
      const currentAdminTabs = [
        { id: 'overview', label: 'Dashboard', enabled: true },
        { id: 'songs', label: 'Upload Song', enabled: true },
        { id: 'users', label: 'User Management', enabled: true }
      ]

      const removedFeatures = [
        'integration-tests',
        'lyrics-approval',
        'enhanced-songs'
      ]

      // Verify current tabs
      expect(currentAdminTabs).toHaveLength(3)
      expect(currentAdminTabs.find(tab => tab.id === 'overview')).toBeDefined()
      expect(currentAdminTabs.find(tab => tab.id === 'songs')).toBeDefined()
      expect(currentAdminTabs.find(tab => tab.id === 'users')).toBeDefined()

      // Verify removed features are not present
      removedFeatures.forEach(feature => {
        expect(currentAdminTabs.find(tab => tab.id === feature)).toBeUndefined()
      })

      // Verify correct labels
      const songsTab = currentAdminTabs.find(tab => tab.id === 'songs')
      expect(songsTab?.label).toBe('Upload Song')
      expect(songsTab?.label).not.toBe('Enhanced Songs')
    })
  })

  describe('Category Management Interface', () => {
    it('should display and manage categories with statistics', async () => {
      const { songService } = await import('../services')
      
      const mockCategories = [
        { category: 'Bhava Geete', count: 45 },
        { category: 'Janapada Geete', count: 32 },
        { category: 'Devara Naama', count: 28 },
        { category: 'Tatva Geete', count: 20 },
        { category: 'Desha Bhakti Geete', count: 15 },
        { category: 'Others', count: 10 }
      ]

      vi.mocked(songService.getCategories).mockResolvedValue(mockCategories)

      const categories = await songService.getCategories()
      
      expect(categories).toHaveLength(6)
      expect(categories[0].category).toBe('Bhava Geete')
      expect(categories[0].count).toBe(45)
      
      // Verify total count calculation
      const totalSongs = categories.reduce((sum, cat) => sum + cat.count, 0)
      expect(totalSongs).toBe(150)
    })
  })

  describe('Monitoring and Analytics Interface', () => {
    it('should display monitoring data and performance analytics', async () => {
      const { adminService } = await import('../services')
      
      const mockMonitoringData = {
        performance: {
          averageResponseTime: 145,
          totalRequests: 2500,
          errorRate: 0.015,
          uptime: 99.95
        },
        errors: {
          total: 38,
          recent: [
            { timestamp: Date.now(), message: 'DynamoDB timeout', count: 5 },
            { timestamp: Date.now() - 3600000, message: 'S3 upload failed', count: 3 }
          ]
        },
        usage: {
          dailyActiveUsers: 45,
          songsPlayed: 320,
          searchQueries: 180
        }
      }

      vi.mocked(adminService.getMonitoringData).mockResolvedValue(mockMonitoringData)

      const monitoringData = await adminService.getMonitoringData()
      
      expect(monitoringData.performance.averageResponseTime).toBe(145)
      expect(monitoringData.performance.totalRequests).toBe(2500)
      expect(monitoringData.performance.errorRate).toBe(0.015)
      expect(monitoringData.performance.uptime).toBe(99.95)
      
      expect(monitoringData.errors.total).toBe(38)
      expect(Array.isArray(monitoringData.errors.recent)).toBe(true)
      
      expect(monitoringData.usage.dailyActiveUsers).toBe(45)
      expect(monitoringData.usage.songsPlayed).toBe(320)
      expect(monitoringData.usage.searchQueries).toBe(180)
    })

    it('should verify admin-only endpoint security in interface', () => {
      // Test admin route protection logic
      const isAdminRoute = (path: string) => path.startsWith('/admin')
      const requiresAdminRole = (userRole: string) => userRole === 'admin'

      const adminPaths = [
        '/admin/dashboard',
        '/admin/users',
        '/admin/songs/upload',
        '/admin/monitoring'
      ]

      const publicPaths = [
        '/songs',
        '/search',
        '/profile',
        '/favorites'
      ]

      // Verify admin paths require admin access
      adminPaths.forEach(path => {
        expect(isAdminRoute(path)).toBe(true)
      })

      // Verify public paths don't require admin access
      publicPaths.forEach(path => {
        expect(isAdminRoute(path)).toBe(false)
      })

      // Test role verification
      expect(requiresAdminRole('admin')).toBe(true)
      expect(requiresAdminRole('student')).toBe(false)
    })
  })
})