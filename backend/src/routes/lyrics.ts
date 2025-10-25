import { Router } from 'express'
import {
    getMySongs,
    getSongLyrics,
    removeLyricsFromSong,
    uploadLyricsToSong,
} from '../controllers/lyricsController'
import { authenticate } from '../middleware/auth'
import { uploadLimiter } from '../middleware/rateLimiter'
import { handleUploadError, uploadSingle } from '../middleware/upload'

const router = Router()

/**
 * @route   POST /api/lyrics/upload/:songId
 * @desc    Upload lyrics file to existing song
 * @access  Private (admin only)
 * @file    lyricsFile (multipart/form-data)
 */
router.post(
  '/upload/:songId',
  uploadLimiter,
  authenticate,
  uploadSingle,
  handleUploadError,
  uploadLyricsToSong
)

/**
 * @route   GET /api/lyrics/my-songs
 * @desc    Get current user's uploaded songs
 * @access  Private (authenticated users)
 * @query   { page?: number, limit?: number }
 */
router.get('/my-songs', authenticate, getMySongs)

/**
 * @route   GET /api/lyrics/song/:songId
 * @desc    Get lyrics for a specific song
 * @access  Public
 */
router.get('/song/:songId', getSongLyrics)

/**
 * @route   DELETE /api/lyrics/song/:songId
 * @desc    Remove lyrics from a song (admin only)
 * @access  Private (admin only)
 */
router.delete('/song/:songId', authenticate, removeLyricsFromSong)

export default router
