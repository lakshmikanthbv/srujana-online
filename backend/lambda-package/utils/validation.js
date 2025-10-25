"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateQuery = exports.validateYouTubeUrl = exports.validateFileUpload = exports.validateEnhancedSong = exports.validate = exports.songQuerySchema = exports.createEnhancedSongSchema = exports.updateProfileSchema = exports.updateSongSchema = exports.createSongSchema = exports.loginSchema = exports.registerSchema = void 0;
const joi_1 = __importDefault(require("joi"));
exports.registerSchema = joi_1.default.object({
    name: joi_1.default.string().trim().min(2).max(100).required().messages({
        'string.empty': 'Name is required',
        'string.min': 'Name must be at least 2 characters long',
        'string.max': 'Name cannot exceed 100 characters',
    }),
    email: joi_1.default.string().email().lowercase().trim().required().messages({
        'string.empty': 'Email is required',
        'string.email': 'Please provide a valid email address',
    }),
    password: joi_1.default.string().min(6).max(128).required().messages({
        'string.empty': 'Password is required',
        'string.min': 'Password must be at least 6 characters long',
        'string.max': 'Password cannot exceed 128 characters',
    }),
});
exports.loginSchema = joi_1.default.object({
    email: joi_1.default.string().email().lowercase().trim().required().messages({
        'string.empty': 'Email is required',
        'string.email': 'Please provide a valid email address',
    }),
    password: joi_1.default.string().required().messages({
        'string.empty': 'Password is required',
    }),
});
exports.createSongSchema = joi_1.default.object({
    title: joi_1.default.string().trim().min(1).max(200).required().messages({
        'string.empty': 'Song title is required',
        'string.max': 'Song title cannot exceed 200 characters',
    }),
    titleKannada: joi_1.default.string().trim().max(200).allow('').messages({
        'string.max': 'Kannada title cannot exceed 200 characters',
    }),
    category: joi_1.default.string()
        .valid('Bhava Geete', 'Janapada Geete', 'Devara Naama', 'Tatva Geete', 'Desha Bhakti Geete', 'Others')
        .required()
        .messages({
        'any.only': 'Category must be one of: Bhava Geete, Janapada Geete, Devara Naama, Tatva Geete, Desha Bhakti Geete, Others',
        'string.empty': 'Category is required',
    }),
    description: joi_1.default.string().trim().max(1000).allow('').messages({
        'string.max': 'Description cannot exceed 1000 characters',
    }),
    tags: joi_1.default.array()
        .items(joi_1.default.string().trim().min(1).max(50))
        .default([])
        .messages({
        'array.base': 'Tags must be an array',
    }),
    songFileUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid song file URL',
        'string.max': 'Song file URL cannot exceed 500 characters',
    }),
    youtubeUrl: joi_1.default.string()
        .trim()
        .pattern(/^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)[a-zA-Z0-9_-]{11}(&.*)?$/)
        .allow('')
        .messages({
        'string.pattern.base': 'Please provide a valid YouTube URL',
    }),
    lyricsFileUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid lyrics file URL',
        'string.max': 'Lyrics file URL cannot exceed 500 characters',
    }),
    thumbnailUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid thumbnail URL',
        'string.max': 'Thumbnail URL cannot exceed 500 characters',
    }),
    lyrics: joi_1.default.string().trim().max(10000).allow('').messages({
        'string.max': 'Lyrics cannot exceed 10000 characters',
    }),
    audioUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid audio URL',
        'string.max': 'Audio URL cannot exceed 500 characters',
    }),
}).custom((value, helpers) => {
    const hasContent = !!(value.songFileUrl ||
        value.youtubeUrl ||
        value.lyricsFileUrl ||
        value.audioUrl);
    if (!hasContent) {
        return helpers.error('custom.content', {
            message: 'At least one content type is required: songFileUrl, youtubeUrl, or lyricsFileUrl',
        });
    }
    return value;
});
exports.updateSongSchema = joi_1.default.object({
    title: joi_1.default.string().trim().min(1).max(200).messages({
        'string.max': 'Song title cannot exceed 200 characters',
    }),
    titleKannada: joi_1.default.string().trim().max(200).allow('').messages({
        'string.max': 'Kannada title cannot exceed 200 characters',
    }),
    category: joi_1.default.string()
        .valid('Bhava Geete', 'Janapada Geete', 'Devara Naama', 'Tatva Geete', 'Desha Bhakti Geete', 'Others')
        .messages({
        'any.only': 'Category must be one of: Bhava Geete, Janapada Geete, Devara Naama, Tatva Geete, Desha Bhakti Geete, Others',
    }),
    description: joi_1.default.string().trim().max(1000).allow('').messages({
        'string.max': 'Description cannot exceed 1000 characters',
    }),
    tags: joi_1.default.array().items(joi_1.default.string().trim().min(1).max(50)).messages({
        'array.base': 'Tags must be an array',
    }),
    songFileUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid song file URL',
        'string.max': 'Song file URL cannot exceed 500 characters',
    }),
    youtubeUrl: joi_1.default.string()
        .trim()
        .pattern(/^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)[a-zA-Z0-9_-]{11}(&.*)?$/)
        .allow('')
        .messages({
        'string.pattern.base': 'Please provide a valid YouTube URL',
    }),
    lyricsFileUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid lyrics file URL',
        'string.max': 'Lyrics file URL cannot exceed 500 characters',
    }),
    thumbnailUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid thumbnail URL',
        'string.max': 'Thumbnail URL cannot exceed 500 characters',
    }),
    lyrics: joi_1.default.string().trim().max(10000).allow('').messages({
        'string.max': 'Lyrics cannot exceed 10000 characters',
    }),
    audioUrl: joi_1.default.string().uri().trim().max(500).allow('').messages({
        'string.uri': 'Please provide a valid audio URL',
        'string.max': 'Audio URL cannot exceed 500 characters',
    }),
    isActive: joi_1.default.boolean(),
});
exports.updateProfileSchema = joi_1.default.object({
    name: joi_1.default.string().trim().min(2).max(100).messages({
        'string.min': 'Name must be at least 2 characters long',
        'string.max': 'Name cannot exceed 100 characters',
    }),
});
exports.createEnhancedSongSchema = joi_1.default.object({
    title: joi_1.default.string().trim().min(1).max(200).required().messages({
        'string.empty': 'Song title is required',
        'string.max': 'Song title cannot exceed 200 characters',
    }),
    titleKannada: joi_1.default.string().trim().max(200).allow('').messages({
        'string.max': 'Kannada title cannot exceed 200 characters',
    }),
    category: joi_1.default.string()
        .valid('Bhava Geete', 'Janapada Geete', 'Devara Naama', 'Tatva Geete', 'Desha Bhakti Geete', 'Others')
        .required()
        .messages({
        'any.only': 'Category must be one of: Bhava Geete, Janapada Geete, Devara Naama, Tatva Geete, Desha Bhakti Geete, Others',
        'string.empty': 'Category is required',
    }),
    description: joi_1.default.string().trim().max(1000).allow('').messages({
        'string.max': 'Description cannot exceed 1000 characters',
    }),
    tags: joi_1.default.alternatives()
        .try(joi_1.default.array().items(joi_1.default.string().trim().min(1).max(50)).max(20), joi_1.default.string().trim().max(1000))
        .default([])
        .messages({
        'array.max': 'Maximum 20 tags allowed',
        'string.max': 'Each tag must be between 1 and 50 characters',
    }),
    youtubeUrl: joi_1.default.string()
        .trim()
        .uri()
        .pattern(/^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)[a-zA-Z0-9_-]{11}(&.*)?$/)
        .allow('')
        .messages({
        'string.uri': 'Please provide a valid URL',
        'string.pattern.base': 'Please provide a valid YouTube URL',
    }),
    hasSongFile: joi_1.default.boolean().default(false),
    hasLyricsFile: joi_1.default.boolean().default(false),
    hasThumbnailFile: joi_1.default.boolean().default(false),
})
    .custom((value, helpers) => {
    const hasYouTubeUrl = value.youtubeUrl && value.youtubeUrl.trim().length > 0;
    const hasSongFile = value.hasSongFile === true;
    const hasLyricsFile = value.hasLyricsFile === true;
    if (!hasYouTubeUrl && !hasSongFile && !hasLyricsFile) {
        return helpers.error('content.required');
    }
    return value;
}, 'Content requirement validation')
    .messages({
    'content.required': 'At least one content type is required: Song File, YouTube URL, or Lyrics File',
});
exports.songQuerySchema = joi_1.default.object({
    category: joi_1.default.string().valid('Classical', 'Folk', 'Devotional').messages({
        'any.only': 'Category must be Classical, Folk, or Devotional',
    }),
    search: joi_1.default.string().trim().max(100).messages({
        'string.max': 'Search term cannot exceed 100 characters',
    }),
    page: joi_1.default.number().integer().min(1).default(1).messages({
        'number.base': 'Page must be a number',
        'number.integer': 'Page must be a whole number',
        'number.min': 'Page must be at least 1',
    }),
    limit: joi_1.default.number().integer().min(1).max(100).default(20).messages({
        'number.base': 'Limit must be a number',
        'number.integer': 'Limit must be a whole number',
        'number.min': 'Limit must be at least 1',
        'number.max': 'Limit cannot exceed 100',
    }),
});
const validate = (schema) => {
    return (req, res, next) => {
        const { error, value } = schema.validate(req.body, {
            abortEarly: false,
            stripUnknown: true,
        });
        if (error) {
            const validationErrors = error.details.map(detail => ({
                field: detail.path.join('.'),
                message: detail.message,
                type: detail.type,
                value: detail.context?.value,
            }));
            const errorMessage = error.details
                .map(detail => detail.message)
                .join(', ');
            return res.status(400).json({
                success: false,
                error: {
                    message: errorMessage,
                    code: 'VALIDATION_ERROR',
                    details: validationErrors,
                },
            });
        }
        req.body = value;
        next();
    };
};
exports.validate = validate;
const validateEnhancedSong = (req, res, next) => {
    const files = req.files;
    req.body.hasSongFile = !!(files?.songFile && files.songFile.length > 0);
    req.body.hasLyricsFile = !!(files?.lyricsFile && files.lyricsFile.length > 0);
    req.body.hasThumbnailFile = !!(files?.thumbnailFile && files.thumbnailFile.length > 0);
    return (0, exports.validate)(exports.createEnhancedSongSchema)(req, res, next);
};
exports.validateEnhancedSong = validateEnhancedSong;
const validateFileUpload = (file, type) => {
    const fileConfigs = {
        song: {
            maxSize: 10 * 1024 * 1024,
            allowedTypes: [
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
            allowedExtensions: [
                '.mp3',
                '.wav',
                '.m4a',
                '.flac',
                '.mp4',
                '.avi',
                '.mov',
                '.webm',
            ],
        },
        lyrics: {
            maxSize: 10 * 1024 * 1024,
            allowedTypes: [
                'image/jpeg',
                'image/jpg',
                'image/png',
                'image/webp',
                'image/gif',
            ],
            allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
        },
        thumbnail: {
            maxSize: 5 * 1024 * 1024,
            allowedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
            allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
        },
    };
    const config = fileConfigs[type];
    const errors = [];
    if (!file) {
        return { isValid: false, errors: ['File is required'] };
    }
    if (file.size > config.maxSize) {
        const maxSizeMB = Math.round(config.maxSize / (1024 * 1024));
        const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100;
        errors.push(`File size must be under ${maxSizeMB}MB. Current size: ${fileSizeMB}MB`);
    }
    if (!config.allowedTypes.includes(file.mimetype || file.type)) {
        errors.push(`Invalid file format. Allowed formats: ${config.allowedExtensions.join(', ')}`);
    }
    const fileExtension = file.originalname
        ? file.originalname
            .toLowerCase()
            .substring(file.originalname.lastIndexOf('.'))
        : file.name
            ? file.name.toLowerCase().substring(file.name.lastIndexOf('.'))
            : '';
    if (fileExtension && !config.allowedExtensions.includes(fileExtension)) {
        errors.push(`Invalid file extension. Allowed extensions: ${config.allowedExtensions.join(', ')}`);
    }
    return {
        isValid: errors.length === 0,
        errors,
    };
};
exports.validateFileUpload = validateFileUpload;
const validateYouTubeUrl = (url) => {
    if (!url || typeof url !== 'string') {
        return {
            isValid: false,
            error: 'YouTube URL is required',
            videoId: null,
        };
    }
    const patterns = [
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})(?:&.*)?$/,
        /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
        /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([a-zA-Z0-9_-]{11})(?:\?.*)?$/,
    ];
    for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match && match[1]) {
            return {
                isValid: true,
                error: null,
                videoId: match[1],
            };
        }
    }
    return {
        isValid: false,
        error: 'Invalid YouTube URL format. Please provide a valid YouTube video URL.',
        videoId: null,
    };
};
exports.validateYouTubeUrl = validateYouTubeUrl;
const validateQuery = (schema) => {
    return (req, res, next) => {
        const { error, value } = schema.validate(req.query, {
            abortEarly: false,
            stripUnknown: true,
        });
        if (error) {
            const errorMessage = error.details
                .map(detail => detail.message)
                .join(', ');
            return res.status(400).json({
                success: false,
                error: {
                    message: errorMessage,
                    code: 'VALIDATION_ERROR',
                },
            });
        }
        req.query = value;
        next();
    };
};
exports.validateQuery = validateQuery;
//# sourceMappingURL=validation.js.map