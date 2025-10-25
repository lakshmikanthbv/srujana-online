"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleUploadError = exports.uploadSingle = void 0;
const multer_1 = __importDefault(require("multer"));
const storage = multer_1.default.memoryStorage();
const fileFilter = (_req, file, cb) => {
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
const upload = (0, multer_1.default)({
    storage,
    fileFilter,
    limits: {
        fileSize: 50 * 1024,
        files: 1,
    },
});
exports.uploadSingle = upload.single('lyricsFile');
const handleUploadError = (error, _req, res, _next) => {
    if (error instanceof multer_1.default.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'File size too large. Maximum size is 50KB.',
                    code: 'FILE_TOO_LARGE',
                },
            });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Too many files. Only one file allowed per upload.',
                    code: 'TOO_MANY_FILES',
                },
            });
        }
        if (error.code === 'LIMIT_UNEXPECTED_FILE') {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Unexpected field name. Use "lyricsFile" as the field name.',
                    code: 'UNEXPECTED_FIELD',
                },
            });
        }
    }
    if (error.message.includes('Only image files')) {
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
exports.default = upload;
//# sourceMappingURL=upload.js.map