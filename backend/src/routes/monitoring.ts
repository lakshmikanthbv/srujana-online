import { Router } from 'express'
import {
    getErrorAnalytics,
    getMonitoringAnalytics,
    getPerformanceAnalytics,
    healthCheck
} from '../controllers/monitoringController'
import { authenticate, requireAdmin } from '../middleware/auth'

const router = Router()

// Public health check
router.get('/health', healthCheck)

// Admin-only monitoring endpoints
router.get('/performance', authenticate, requireAdmin, getPerformanceAnalytics)
router.get('/errors', authenticate, requireAdmin, getErrorAnalytics)
router.get('/analytics', authenticate, requireAdmin, getMonitoringAnalytics)

export default router