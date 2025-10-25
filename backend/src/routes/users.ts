import express from 'express'
import { authenticate } from '../middleware/auth'
import { validate } from '../utils/validation'
import { updateProfileSchema } from '../utils/validation'
import {
  getUserProfile,
  updateUserProfile,
  addToFavorites,
  removeFromFavorites,
  getUserFavorites,
} from '../controllers/userController'

const router = express.Router()

// All user routes require authentication
router.use(authenticate)

// Profile routes
router.get('/profile', getUserProfile)
router.put('/profile', validate(updateProfileSchema), updateUserProfile)

// Favorites routes
router.get('/favorites', getUserFavorites)
router.post('/favorites/:songId', addToFavorites)
router.delete('/favorites/:songId', removeFromFavorites)

export default router
