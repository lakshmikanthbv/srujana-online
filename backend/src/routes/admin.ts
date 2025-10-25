import { Router } from 'express'
import {
    deleteSong,
    getAdminSongs,
    getAdminStatistics,
    refreshCategoryStats,
    updateSong,
    uploadSong
} from '../controllers/adminController'
import { getSearchAnalytics } from '../controllers/songController'
import { authenticate, requireAdmin } from '../middleware/auth'
import { adminLimiter, uploadLimiter } from '../middleware/rateLimiter'
import { handleUploadError, uploadMultiple } from '../middleware/upload'

const router = Router()

// All admin routes require authentication, admin role, and rate limiting
router.use(adminLimiter, authenticate, requireAdmin)

// Import song controller functions
import { songQuerySchema, validateQuery } from '../utils/validation'

// User management endpoints temporarily removed due to TypeScript issues
// Use scripts/list-users.js and scripts/make-admin.js for user management

/**
 * @route   GET /api/admin/statistics
 * @desc    Get admin dashboard statistics
 * @access  Private (admin only)
 */
router.get('/statistics', getAdminStatistics)

/**
 * @route   GET /api/admin/songs
 * @desc    Get all songs for admin management
 * @access  Private (admin only)
 */
router.get('/songs', validateQuery(songQuerySchema), getAdminSongs)

/**
 * @route   POST /api/admin/songs/upload
 * @desc    Upload song with files (admin only)
 * @access  Private (admin only)
 * @files   songFile, lyricsFile, thumbnailFile (multipart/form-data)
 */
router.post(
  '/songs/upload',
  uploadLimiter,
  uploadMultiple,
  handleUploadError,
  uploadSong
)

/**
 * @route   PUT /api/admin/songs/:songId
 * @desc    Update song (admin only)
 * @access  Private (admin only)
 */
router.put('/songs/:songId', updateSong)

/**
 * @route   DELETE /api/admin/songs/:songId
 * @desc    Delete song (admin only)
 * @access  Private (admin only)
 */
router.delete('/songs/:songId', deleteSong)

/**
 * @route   GET /api/admin/search/analytics
 * @desc    Get search analytics and performance metrics (admin only)
 * @access  Private (admin only)
 */
router.get('/search/analytics', getSearchAnalytics)

/**
 * @route   POST /api/admin/categories/refresh
 * @desc    Refresh category statistics (admin only)
 * @access  Private (admin only)
 */
router.post('/categories/refresh', refreshCategoryStats)

export default router
