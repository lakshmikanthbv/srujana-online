"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleUploadError = exports.uploadMultiple = exports.uploadSingle = void 0;
const multer_1 = __importDefault(require("multer"));
const storage = multer_1.default.memoryStorage();
const lyricsFileFilter = (_req, file, cb) => {
    const allowedMimeTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/gif',
        'image/webp',
    ];
    if (allowedMimeTypes.includes(file.mimetype)) {
        cb(null, true);
    }
    else {
        cb(new Error('Only image files (JPEG, PNG, GIF, WebP) are allowed'));
    }
};
const songFileFilter = (_req, file, cb) => {
    const allowedMimeTypes = {
        songFile: [
            'audio/mpeg',
            'audio/mp3',
            'audio/wav',
            'audio/m4a',
            'audio/flac',
            'video/mp4',
            'video/avi',
            'video/mov',
            'video/webm',
        ],
        lyricsFile: [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
            'image/gif',
        ],
        thumbnailFile: [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
        ],
    };
    const fieldName = file.fieldname;
    const allowedTypes = allowedMimeTypes[fieldName];
    if (allowedTypes && allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    }
    else {
        cb(new Error(`Invalid file type for ${fieldName}. Check allowed formats.`));
    }
};
const lyricsUpload = (0, multer_1.default)({
    storage,
    fileFilter: lyricsFileFilter,
    limits: {
        fileSize: 50 * 1024,
        files: 1,
    },
});
const songUpload = (0, multer_1.default)({
    storage,
    fileFilter: songFileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 3,
    },
});
exports.uploadSingle = lyricsUpload.single('lyricsFile');
exports.uploadMultiple = songUpload.fields([
    { name: 'songFile', maxCount: 1 },
    { name: 'lyricsFile', maxCount: 1 },
    { name: 'thumbnailFile', maxCount: 1 },
]);
const handleUploadError = (error, _req, res, _next) => {
    if (error instanceof multer_1.default.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'File size too large. Maximum size is 10MB per file.',
                    code: 'FILE_TOO_LARGE',
                },
            });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Too many files. Maximum 3 files allowed (song, lyrics, thumbnail).',
                    code: 'TOO_MANY_FILES',
                },
            });
        }
        if (error.code === 'LIMIT_UNEXPECTED_FILE') {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Unexpected field name. Use "songFile", "lyricsFile", or "thumbnailFile".',
                    code: 'UNEXPECTED_FIELD',
                },
            });
        }
    }
    if (error.message.includes('Invalid file type')) {
        return res.status(400).json({
            success: false,
            error: {
                message: error.message,
                code: 'INVALID_FILE_TYPE',
            },
        });
    }
    return res.status(400).json({
        success: false,
        error: {
            message: 'File upload failed. Please try again.',
            code: 'UPLOAD_ERROR',
        },
    });
};
exports.handleUploadError = handleUploadError;
exports.default = lyricsUpload;
//# sourceMappingURL=upload.js.map