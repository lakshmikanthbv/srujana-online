"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const monitoringController_1 = require("../controllers/monitoringController");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
router.get('/health', monitoringController_1.healthCheck);
router.get('/performance', auth_1.authenticate, auth_1.requireAdmin, monitoringController_1.getPerformanceAnalytics);
router.get('/errors', auth_1.authenticate, auth_1.requireAdmin, monitoringController_1.getErrorAnalytics);
router.get('/analytics', auth_1.authenticate, auth_1.requireAdmin, monitoringController_1.getMonitoringAnalytics);
exports.default = router;
//# sourceMappingURL=monitoring.js.map