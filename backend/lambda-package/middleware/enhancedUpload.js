"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleEnhancedUploadError = exports.uploadEnhancedSong = void 0;
const multer_1 = __importDefault(require("multer"));
const storage = multer_1.default.memoryStorage();
const enhancedFileFilter = (_req, file, cb) => {
    const fieldName = file.fieldname;
    switch (fieldName) {
        case 'songFile': {
            const songMimeTypes = [
                'audio/mpeg',
                'audio/mp3',
                'audio/wav',
                'audio/m4a',
                'audio/flac',
                'video/mp4',
                'video/avi',
                'video/mov',
                'video/webm',
            ];
            if (songMimeTypes.includes(file.mimetype)) {
                cb(null, true);
            }
            else {
                cb(new Error('Invalid song file format. Allowed formats: MP3, WAV, M4A, FLAC, MP4, AVI, MOV, WebM'));
            }
            break;
        }
        case 'lyricsFile': {
            const lyricsMimeTypes = [
                'image/jpeg',
                'image/jpg',
                'image/png',
                'image/webp',
                'image/gif',
            ];
            if (lyricsMimeTypes.includes(file.mimetype)) {
                cb(null, true);
            }
            else {
                cb(new Error('Invalid lyrics file format. Allowed formats: JPEG, PNG, WebP, GIF'));
            }
            break;
        }
        case 'thumbnailFile': {
            const thumbnailMimeTypes = [
                'image/jpeg',
                'image/jpg',
                'image/png',
                'image/webp',
            ];
            if (thumbnailMimeTypes.includes(file.mimetype)) {
                cb(null, true);
            }
            else {
                cb(new Error('Invalid thumbnail file format. Allowed formats: JPEG, PNG, WebP'));
            }
            break;
        }
        default:
            cb(new Error(`Unexpected field name: ${fieldName}. Expected: songFile, lyricsFile, or thumbnailFile`));
    }
};
const enhancedUpload = (0, multer_1.default)({
    storage,
    fileFilter: enhancedFileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 3,
        fields: 20,
    },
});
exports.uploadEnhancedSong = enhancedUpload.fields([
    { name: 'songFile', maxCount: 1 },
    { name: 'lyricsFile', maxCount: 1 },
    { name: 'thumbnailFile', maxCount: 1 },
]);
const handleEnhancedUploadError = (error, _req, res, _next) => {
    if (error instanceof multer_1.default.MulterError) {
        switch (error.code) {
            case 'LIMIT_FILE_SIZE':
                return res.status(400).json({
                    success: false,
                    error: {
                        message: 'File size too large. Maximum size is 10MB per file.',
                        code: 'FILE_TOO_LARGE',
                        field: error.field,
                    },
                });
            case 'LIMIT_FILE_COUNT':
                return res.status(400).json({
                    success: false,
                    error: {
                        message: 'Too many files. Maximum 3 files allowed (song, lyrics, thumbnail).',
                        code: 'TOO_MANY_FILES',
                    },
                });
            case 'LIMIT_UNEXPECTED_FILE':
                return res.status(400).json({
                    success: false,
                    error: {
                        message: `Unexpected field name: ${error.field}. Expected: songFile, lyricsFile, or thumbnailFile.`,
                        code: 'UNEXPECTED_FIELD',
                        field: error.field,
                    },
                });
            case 'LIMIT_PART_COUNT':
                return res.status(400).json({
                    success: false,
                    error: {
                        message: 'Too many form fields.',
                        code: 'TOO_MANY_FIELDS',
                    },
                });
            default:
                return res.status(400).json({
                    success: false,
                    error: {
                        message: `Upload error: ${error.message}`,
                        code: 'UPLOAD_ERROR',
                    },
                });
        }
    }
    if (error.message.includes('Invalid') ||
        error.message.includes('Unexpected field')) {
        return res.status(400).json({
            success: false,
            error: {
                message: error.message,
                code: 'INVALID_FILE_TYPE',
            },
        });
    }
    return res.status(500).json({
        success: false,
        error: {
            message: 'File upload failed. Please try again.',
            code: 'UPLOAD_ERROR',
        },
    });
};
exports.handleEnhancedUploadError = handleEnhancedUploadError;
exports.default = enhancedUpload;
//# sourceMappingURL=enhancedUpload.js.map