import { Router } from 'express'
import {
    createEnhancedSong,
    createSong,
    deleteSong,
    getAllSongsAdmin,
    getAvailableCategories,
    getSongById,
    getSongs,
    getSongsByCategory,
    refreshFileUrl,
    searchSongs,
    toggleSongStatus,
    updateSong,
    validateYouTubeUrl
} from '../controllers/songController'
import { authenticate, requireAdmin } from '../middleware/auth'
import {
    handleEnhancedUploadError,
    uploadEnhancedSong,
} from '../middleware/enhancedUpload'
import {
    createSongSchema,
    songQuerySchema,
    updateSongSchema,
    validate,
    validateEnhancedSong,
    validateQuery,
} from '../utils/validation'

const router = Router()

// Public routes - song browsing
router.get('/', validateQuery(songQuerySchema), getSongs)
router.get('/search', searchSongs)
router.get('/categories', getAvailableCategories)
router.get('/category/:category', getSongsByCategory)
router.get('/:id', getSongById)

// File URL refresh endpoint
router.post('/:songId/refresh-url/:fileType', refreshFileUrl)

// YouTube validation endpoint
router.post('/youtube/validate', authenticate, requireAdmin, validateYouTubeUrl)

// Legacy API compatibility routes (for backward compatibility)
router.post(
  '/',
  authenticate,
  requireAdmin,
  validate(createSongSchema),
  createSong
)
router.put(
  '/:id',
  authenticate,
  requireAdmin,
  validate(updateSongSchema),
  updateSong
)
router.delete('/:id', authenticate, requireAdmin, deleteSong)

// Admin routes - song management
router.get(
  '/admin/all',
  authenticate,
  requireAdmin,
  validateQuery(songQuerySchema),
  getAllSongsAdmin
)
router.post(
  '/admin',
  authenticate,
  requireAdmin,
  validate(createSongSchema),
  createSong
)
router.post(
  '/admin/enhanced',
  authenticate,
  requireAdmin,
  uploadEnhancedSong,
  handleEnhancedUploadError,
  validateEnhancedSong,
  createEnhancedSong
)
router.put(
  '/admin/:id',
  authenticate,
  requireAdmin,
  validate(updateSongSchema),
  updateSong
)
router.delete('/admin/:id', authenticate, requireAdmin, deleteSong)
router.patch(
  '/admin/:id/toggle-status',
  authenticate,
  requireAdmin,
  toggleSongStatus
)

export default router
