"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const lyricsController_1 = require("../controllers/lyricsController");
const auth_1 = require("../middleware/auth");
const rateLimiter_1 = require("../middleware/rateLimiter");
const upload_1 = require("../middleware/upload");
const router = (0, express_1.Router)();
router.post('/upload', rateLimiter_1.uploadLimiter, auth_1.authenticate, upload_1.uploadSingle, upload_1.handleUploadError, lyricsController_1.uploadLyrics);
router.get('/my-uploads', auth_1.authenticate, lyricsController_1.getMyUploads);
router.get('/song/:songTitle', lyricsController_1.getSongLyrics);
router.delete('/:uploadId', auth_1.authenticate, lyricsController_1.deleteLyricsUpload);
exports.default = router;
//# sourceMappingURL=lyrics.js.map