import { Router } from 'express'
import { register, login } from '../controllers/authController'
import { validate } from '../utils/validation'
import { registerSchema, loginSchema } from '../utils/validation'
import { authLimiter } from '../middleware/rateLimiter'

const router = Router()

// Public routes with rate limiting
router.post('/register', authLimiter, validate(registerSchema), register)
router.post('/login', authLimiter, validate(loginSchema), login)

export default router
