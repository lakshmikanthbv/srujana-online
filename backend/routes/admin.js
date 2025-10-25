"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const adminController_1 = require("../controllers/adminController");
const auth_1 = require("../middleware/auth");
const rateLimiter_1 = require("../middleware/rateLimiter");
const upload_1 = require("../middleware/upload");
const router = (0, express_1.Router)();
router.use(rateLimiter_1.adminLimiter, auth_1.authenticate, auth_1.requireAdmin);
const songController_1 = require("../controllers/songController");
const validation_1 = require("../utils/validation");
router.get('/songs', (0, validation_1.validateQuery)(validation_1.songQuerySchema), songController_1.getAllSongsAdmin);
router.get('/lyrics-uploads', adminController_1.getPendingLyricsUploads);
router.put('/lyrics-uploads/:uploadId/approve', adminController_1.approveLyricsUpload);
router.get('/lyrics-uploads/song/:songTitle', adminController_1.getSongLyricsUploads);
router.post('/lyrics-uploads/replace/:approvedUploadId', rateLimiter_1.uploadLimiter, upload_1.uploadSingle, upload_1.handleUploadError, adminController_1.replaceLyrics);
router.post('/lyrics-uploads/batch-action', adminController_1.batchProcessUploads);
exports.default = router;
//# sourceMappingURL=admin.js.map