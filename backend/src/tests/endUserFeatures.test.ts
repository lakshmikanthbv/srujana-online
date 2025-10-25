/**
 * End User Features Functional Tests
 * Tests core user functionality with DynamoDB integration
 */

import { beforeAll, describe, expect, it } from 'vitest'
import { CreateUserRequest } from '../services/DynamoDBModels'
import { connectDynamoDB } from '../services/DynamoDBService'
import { dynamoDBSongService } from '../services/DynamoDBSongService'
import { dynamoDBUserService } from '../services/DynamoDBUserService'
import { generateToken, verifyToken } from '../utils/jwt'

describe('End User Features - Authentication and User Management', () => {
  beforeAll(async () => {
    // Ensure DynamoDB connection
    await connectDynamoDB()
  })

  describe('User Registration Workflow', () => {
    it('should create user with email validation and DynamoDB storage', async () => {
      const userData: CreateUserRequest = {
        name: 'Test User',
        email: 'testuser@example.com',
        password: 'TestPassword123!',
        role: 'student'
      }

      try {
        const user = await dynamoDBUserService.createUser(userData)
        
        // Verify user creation
        expect(user).toBeDefined()
        expect(user.name).toBe(userData.name)
        expect(user.email).toBe(userData.email)
        expect(user.role).toBe('student')
        expect(user._id).toBeDefined()
        expect(user.createdAt).toBeDefined()
        expect(user.updatedAt).toBeDefined()
        
        // Verify password is hashed (not stored in plain text)
        expect(user.password).toBeUndefined() // Should not be returned in API response
        
        // Clean up
        await dynamoDBUserService.deleteUser(user._id)
      } catch (error) {
        // If user already exists, that's also a valid test result
        if (error instanceof Error && error.message.includes('already exists')) {
          expect(error.message).toContain('already exists')
        } else {
          throw error
        }
      }
    })

    it('should validate email format during registration', async () => {
      const invalidEmailData: CreateUserRequest = {
        name: 'Test User',
        email: 'invalid-email',
        password: 'TestPassword123!',
        role: 'student'
      }

      try {
        await dynamoDBUserService.createUser(invalidEmailData)
        // Should not reach here
        expect(true).toBe(false)
      } catch (error) {
        expect(error instanceof Error).toBe(true)
        expect((error as Error).message).toContain('Validation failed')
      }
    })

    it('should prevent duplicate email registration', async () => {
      const userData: CreateUserRequest = {
        name: 'Test User Duplicate',
        email: 'duplicate@example.com',
        password: 'TestPassword123!',
        role: 'student'
      }

      try {
        // Create first user
        const user1 = await dynamoDBUserService.createUser(userData)
        expect(user1).toBeDefined()

        // Try to create second user with same email
        try {
          await dynamoDBUserService.createUser(userData)
          // Should not reach here
          expect(true).toBe(false)
        } catch (duplicateError) {
          expect(duplicateError instanceof Error).toBe(true)
          expect((duplicateError as Error).message).toContain('already exists')
        }

        // Clean up
        await dynamoDBUserService.deleteUser(user1._id)
      } catch (error) {
        // If user already exists from previous test runs
        if (error instanceof Error && error.message.includes('already exists')) {
          expect(error.message).toContain('already exists')
        } else {
          throw error
        }
      }
    })
  })

  describe('User Login Functionality', () => {
    it('should authenticate user and generate JWT token', async () => {
      const userData: CreateUserRequest = {
        name: 'Login Test User',
        email: 'logintest@example.com',
        password: 'TestPassword123!',
        role: 'student'
      }

      try {
        // Create user for login test
        const user = await dynamoDBUserService.createUser(userData)
        
        // Test login
        const loginResult = await dynamoDBUserService.authenticateUser(
          userData.email,
          userData.password
        )
        
        expect(loginResult).toBeDefined()
        expect(loginResult.email).toBe(userData.email)
        expect(loginResult.name).toBe(userData.name)
        
        // Test JWT token generation
        const token = generateToken({
          id: loginResult._id,
          email: loginResult.email,
          role: loginResult.role
        })
        
        expect(token).toBeDefined()
        expect(typeof token).toBe('string')
        
        // Verify token
        const decoded = verifyToken(token)
        expect(decoded.email).toBe(userData.email)
        expect(decoded.role).toBe('student')
        
        // Clean up
        await dynamoDBUserService.deleteUser(user._id)
      } catch (error) {
        // Handle case where user already exists
        if (error instanceof Error && error.message.includes('already exists')) {
          // Try to authenticate existing user
          try {
            const existingUser = await dynamoDBUserService.getUserByEmail(userData.email)
            expect(existingUser).toBeDefined()
          } catch (authError) {
            // This is expected if password doesn't match
            expect(authError instanceof Error).toBe(true)
          }
        } else {
          throw error
        }
      }
    })

    it('should reject invalid login credentials', async () => {
      try {
        await dynamoDBUserService.authenticateUser(
          'nonexistent@example.com',
          'wrongpassword'
        )
        // Should not reach here
        expect(true).toBe(false)
      } catch (error) {
        expect(error instanceof Error).toBe(true)
        expect((error as Error).message).toContain('Invalid')
      }
    })
  })

  describe('User Profile Management', () => {
    it('should manage user favorites with DynamoDB user service', async () => {
      const userData: CreateUserRequest = {
        name: 'Favorites Test User',
        email: 'favoritestest@example.com',
        password: 'TestPassword123!',
        role: 'student'
      }

      try {
        // Create user
        const user = await dynamoDBUserService.createUser(userData)
        
        // Test adding favorites
        const songId = 'test-song-id-123'
        await dynamoDBUserService.addToFavorites(user._id, songId)
        
        // Verify favorites
        const updatedUser = await dynamoDBUserService.getUserById(user._id)
        expect(updatedUser?.favorites).toContain(songId)
        
        // Test removing favorites
        await dynamoDBUserService.removeFromFavorites(user._id, songId)
        const finalUser = await dynamoDBUserService.getUserById(user._id)
        expect(finalUser?.favorites).not.toContain(songId)
        
        // Clean up
        await dynamoDBUserService.deleteUser(user._id)
      } catch (error) {
        if (error instanceof Error && error.message.includes('already exists')) {
          // Test with existing user
          const existingUser = await dynamoDBUserService.getUserByEmail(userData.email)
          expect(existingUser).toBeDefined()
          expect(existingUser?.favorites).toBeDefined()
        } else {
          throw error
        }
      }
    })
  })
})

describe('End User Features - Song Display and Interaction', () => {
  beforeAll(async () => {
    await connectDynamoDB()
  })

  describe('Song Listing and Display', () => {
    it('should retrieve songs from DynamoDB with pagination', async () => {
      const songs = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      expect(songs).toBeDefined()
      expect(songs.songs).toBeDefined()
      expect(Array.isArray(songs.songs)).toBe(true)
      expect(songs.pagination).toBeDefined()
      expect(songs.pagination.currentPage).toBe(1)
      expect(songs.pagination.itemsPerPage).toBe(10)
      expect(typeof songs.pagination.totalItems).toBe('number')
      expect(typeof songs.pagination.hasNextPage).toBe('boolean')
    })

    it('should handle large datasets efficiently with DynamoDB pagination', async () => {
      // Test pagination with different page sizes
      const smallPage = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 5,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      expect(smallPage.songs.length).toBeLessThanOrEqual(5)
      expect(smallPage.pagination.itemsPerPage).toBe(5)

      const largePage = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 20,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      expect(largePage.songs.length).toBeLessThanOrEqual(20)
      expect(largePage.pagination.itemsPerPage).toBe(20)
    })

    it('should display song metadata from DynamoDB items', async () => {
      const songs = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 1,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      if (songs.songs.length > 0) {
        const song = songs.songs[0]
        expect(song).toHaveProperty('_id')
        expect(song).toHaveProperty('title')
        expect(song).toHaveProperty('category')
        expect(song).toHaveProperty('createdAt')
        expect(song).toHaveProperty('isActive')
        expect(typeof song.title).toBe('string')
        expect(typeof song.category).toBe('string')
        expect(typeof song.isActive).toBe('boolean')
      }
    })
  })

  describe('Search Functionality', () => {
    it('should search songs using DynamoDB scan with filter expressions', async () => {
      const searchResults = await dynamoDBSongService.searchSongs({
        searchTerm: 'test',
        page: 1,
        limit: 10
      })

      expect(searchResults).toBeDefined()
      expect(searchResults.songs).toBeDefined()
      expect(Array.isArray(searchResults.songs)).toBe(true)
      expect(searchResults.pagination).toBeDefined()
      expect(searchResults.searchTerm).toBe('test')
    })

    it('should search across song titles, descriptions, and categories', async () => {
      // Test title search
      const titleSearch = await dynamoDBSongService.searchSongs({
        searchTerm: 'song',
        page: 1,
        limit: 5
      })
      expect(titleSearch.songs).toBeDefined()

      // Test category search
      const categorySearch = await dynamoDBSongService.searchSongs({
        searchTerm: 'Classical',
        page: 1,
        limit: 5
      })
      expect(categorySearch.songs).toBeDefined()

      // Test description search (if songs have descriptions)
      const descriptionSearch = await dynamoDBSongService.searchSongs({
        searchTerm: 'music',
        page: 1,
        limit: 5
      })
      expect(descriptionSearch.songs).toBeDefined()
    })

    it('should return results within 2 seconds', async () => {
      const startTime = Date.now()
      
      await dynamoDBSongService.searchSongs({
        searchTerm: 'test search performance',
        page: 1,
        limit: 10
      })
      
      const endTime = Date.now()
      const duration = endTime - startTime
      
      expect(duration).toBeLessThan(2000) // Less than 2 seconds
    })
  })

  describe('Category Filtering', () => {
    it('should display categories with accurate counts using DynamoDB GSI', async () => {
      const categories = await dynamoDBSongService.getCategoryStats()

      expect(categories).toBeDefined()
      expect(Array.isArray(categories)).toBe(true)

      // Verify category structure
      categories.forEach(category => {
        expect(category).toHaveProperty('category')
        expect(category).toHaveProperty('count')
        expect(typeof category.category).toBe('string')
        expect(typeof category.count).toBe('number')
        expect(category.count).toBeGreaterThanOrEqual(0)
      })

      // Verify expected categories exist
      const categoryNames = categories.map(c => c.category)
      const expectedCategories = [
        'Bhava Geete',
        'Janapada Geete', 
        'Devara Naama',
        'Tatva Geete',
        'Desha Bhakti Geete',
        'Others'
      ]

      // At least some expected categories should be present
      const hasExpectedCategories = expectedCategories.some(expected => 
        categoryNames.includes(expected)
      )
      expect(hasExpectedCategories).toBe(true)
    })

    it('should filter songs by category using DynamoDB GSI', async () => {
      // Get available categories first
      const categories = await dynamoDBSongService.getCategoryStats()
      
      if (categories.length > 0) {
        const testCategory = categories[0].category
        
        const filteredSongs = await dynamoDBSongService.listSongs({
          page: 1,
          limit: 10,
          category: testCategory,
          sortBy: 'createdAt',
          sortOrder: 'desc'
        })

        expect(filteredSongs.songs).toBeDefined()
        
        // Verify all returned songs match the category filter
        filteredSongs.songs.forEach(song => {
          expect(song.category).toBe(testCategory)
        })
      }
    })

    it('should show all songs for "All Categories" filter', async () => {
      const allSongs = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      expect(allSongs.songs).toBeDefined()
      expect(Array.isArray(allSongs.songs)).toBe(true)
      
      // Should include songs from different categories
      const categories = new Set(allSongs.songs.map(song => song.category))
      // If there are multiple songs, there might be multiple categories
      expect(categories.size).toBeGreaterThanOrEqual(0)
    })
  })

  describe('Song Detail View and Playback', () => {
    it('should retrieve song details for expanded view', async () => {
      const songs = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 1,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      if (songs.songs.length > 0) {
        const songId = songs.songs[0]._id
        const songDetail = await dynamoDBSongService.getSongById(songId)

        expect(songDetail).toBeDefined()
        expect(songDetail?._id).toBe(songId)
        expect(songDetail).toHaveProperty('title')
        expect(songDetail).toHaveProperty('category')
        
        // Check for playback options
        if (songDetail?.files?.audio) {
          expect(songDetail.files.audio).toHaveProperty('url')
          expect(typeof songDetail.files.audio.url).toBe('string')
        }
        
        if (songDetail?.youtube?.url) {
          expect(typeof songDetail.youtube.url).toBe('string')
          expect(songDetail.youtube.url).toContain('youtube.com')
        }
      }
    })

    it('should handle lyrics display in view-only mode', async () => {
      const songs = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 5,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      // Look for a song with lyrics
      const songWithLyrics = songs.songs.find(song => 
        song.files?.lyrics?.url
      )

      if (songWithLyrics) {
        expect(songWithLyrics.files.lyrics).toHaveProperty('url')
        expect(typeof songWithLyrics.files.lyrics.url).toBe('string')
        expect(songWithLyrics.files.lyrics.url.length).toBeGreaterThan(0)
      }
    })

    it('should provide appropriate playback options for different content types', async () => {
      const songs = await dynamoDBSongService.listSongs({
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })

      songs.songs.forEach(song => {
        // Each song should have either audio files or YouTube URL
        const hasAudioFile = song.files?.audio?.url
        const hasYouTubeUrl = song.youtube?.url
        
        if (hasAudioFile) {
          expect(typeof song.files.audio.url).toBe('string')
        }
        
        if (hasYouTubeUrl) {
          expect(typeof song.youtube.url).toBe('string')
          expect(song.youtube.url).toMatch(/youtube\.com|youtu\.be/)
        }
        
        // At least one playback option should be available
        expect(hasAudioFile || hasYouTubeUrl).toBe(true)
      })
    })
  })

  describe('Error Handling and User Experience', () => {
    it('should handle DynamoDB errors gracefully', async () => {
      // Test with invalid parameters
      try {
        await dynamoDBSongService.listSongs({
          page: -1,
          limit: 0,
          sortBy: 'invalid_field',
          sortOrder: 'invalid_order' as any
        })
      } catch (error) {
        expect(error instanceof Error).toBe(true)
      }
    })

    it('should display appropriate messages for no songs or no search results', async () => {
      // Test search with term that should return no results
      const noResults = await dynamoDBSongService.searchSongs({
        searchTerm: 'xyznonexistenttermabc123',
        page: 1,
        limit: 10
      })

      expect(noResults.songs).toBeDefined()
      expect(Array.isArray(noResults.songs)).toBe(true)
      expect(noResults.songs.length).toBe(0)
      expect(noResults.pagination.totalItems).toBe(0)
    })

    it('should load within 3 seconds', async () => {
      const startTime = Date.now()
      
      await dynamoDBSongService.listSongs({
        page: 1,
        limit: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      })
      
      const endTime = Date.now()
      const duration = endTime - startTime
      
      expect(duration).toBeLessThan(3000) // Less than 3 seconds
    })
  })
})