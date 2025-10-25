"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.fileUploadService = exports.FileUploadService = void 0;
const path = __importStar(require("path"));
const uuid_1 = require("uuid");
const s3Service_1 = require("../utils/s3Service");
const FILE_CONFIGS = {
    song: {
        maxSize: 10 * 1024 * 1024,
        allowedMimeTypes: [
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
        s3Prefix: 'songs/',
    },
    lyrics: {
        maxSize: 10 * 1024 * 1024,
        allowedMimeTypes: [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
            'image/gif',
        ],
        allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
        s3Prefix: 'lyrics/',
    },
    thumbnail: {
        maxSize: 5 * 1024 * 1024,
        allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
        allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
        s3Prefix: 'thumbnails/',
    },
};
class FileUploadService {
    constructor() {
        this.s3Service = (0, s3Service_1.createS3Service)();
    }
    validateFile(file, type) {
        const config = FILE_CONFIGS[type];
        if (!config) {
            return {
                isValid: false,
                error: `Invalid file type: ${type}`,
            };
        }
        if (file.size > config.maxSize) {
            const maxSizeMB = Math.round(config.maxSize / (1024 * 1024));
            const fileSizeMB = Math.round((file.size / (1024 * 1024)) * 100) / 100;
            return {
                isValid: false,
                error: `File size must be under ${maxSizeMB}MB. Current size: ${fileSizeMB}MB`,
            };
        }
        if (!config.allowedMimeTypes.includes(file.mimetype)) {
            return {
                isValid: false,
                error: `Invalid file format. Allowed formats: ${config.allowedExtensions.join(', ')}`,
            };
        }
        const fileExtension = path.extname(file.originalname).toLowerCase();
        if (!config.allowedExtensions.includes(fileExtension)) {
            return {
                isValid: false,
                error: `Invalid file extension. Allowed extensions: ${config.allowedExtensions.join(', ')}`,
            };
        }
        return { isValid: true };
    }
    generateS3Key(type, originalName, songId) {
        const config = FILE_CONFIGS[type];
        const fileExtension = path.extname(originalName).toLowerCase();
        const uniqueId = (0, uuid_1.v4)().substring(0, 8);
        const timestamp = Date.now();
        if (songId) {
            return `${config.s3Prefix}${songId}/${type}-${uniqueId}-${timestamp}${fileExtension}`;
        }
        return `${config.s3Prefix}${type}-${uniqueId}-${timestamp}${fileExtension}`;
    }
    async extractFileMetadata(file, type, s3Key) {
        const metadata = {
            originalName: file.originalname,
            size: file.size,
            mimeType: file.mimetype,
            key: s3Key,
            uploadedAt: new Date(),
        };
        if (type === 'song' &&
            (file.mimetype.startsWith('audio/') || file.mimetype.startsWith('video/'))) {
            metadata.duration = undefined;
        }
        if ((type === 'lyrics' || type === 'thumbnail') &&
            file.mimetype.startsWith('image/')) {
            metadata.dimensions = undefined;
        }
        return metadata;
    }
    async uploadSongFile(file, songId) {
        try {
            const validation = this.validateFile(file, 'song');
            if (!validation.isValid) {
                return {
                    success: false,
                    error: validation.error,
                };
            }
            const s3Key = this.generateS3Key('song', file.originalname, songId);
            const metadata = await this.extractFileMetadata(file, 'song', s3Key);
            const uploadResult = await this.s3Service.uploadFile(file.buffer, s3Key, file.mimetype, songId);
            return {
                success: true,
                url: uploadResult.url,
                key: uploadResult.key,
                metadata,
            };
        }
        catch (error) {
            console.error('Song file upload error:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to upload song file',
            };
        }
    }
    async uploadLyricsFile(file, songId) {
        try {
            const validation = this.validateFile(file, 'lyrics');
            if (!validation.isValid) {
                return {
                    success: false,
                    error: validation.error,
                };
            }
            const s3Key = this.generateS3Key('lyrics', file.originalname, songId);
            const metadata = await this.extractFileMetadata(file, 'lyrics', s3Key);
            const uploadResult = await this.s3Service.uploadFile(file.buffer, s3Key, file.mimetype, songId);
            return {
                success: true,
                url: uploadResult.url,
                key: uploadResult.key,
                metadata,
            };
        }
        catch (error) {
            console.error('Lyrics file upload error:', error);
            return {
                success: false,
                error: error instanceof Error
                    ? error.message
                    : 'Failed to upload lyrics file',
            };
        }
    }
    async uploadThumbnailFile(file, songId) {
        try {
            const validation = this.validateFile(file, 'thumbnail');
            if (!validation.isValid) {
                return {
                    success: false,
                    error: validation.error,
                };
            }
            const s3Key = this.generateS3Key('thumbnail', file.originalname, songId);
            const metadata = await this.extractFileMetadata(file, 'thumbnail', s3Key);
            const uploadResult = await this.s3Service.uploadFile(file.buffer, s3Key, file.mimetype, songId);
            return {
                success: true,
                url: uploadResult.url,
                key: uploadResult.key,
                metadata,
            };
        }
        catch (error) {
            console.error('Thumbnail file upload error:', error);
            return {
                success: false,
                error: error instanceof Error
                    ? error.message
                    : 'Failed to upload thumbnail file',
            };
        }
    }
    async deleteFile(s3Key) {
        try {
            await this.s3Service.deleteFile(s3Key);
            return true;
        }
        catch (error) {
            console.error('File deletion error:', error);
            return false;
        }
    }
    async fileExists(s3Key) {
        try {
            return await this.s3Service.fileExists(s3Key);
        }
        catch (error) {
            console.error('File existence check error:', error);
            return false;
        }
    }
    async getFileMetadata(s3Key) {
        try {
            return await this.s3Service.getFileMetadata(s3Key);
        }
        catch (error) {
            console.error('File metadata retrieval error:', error);
            return null;
        }
    }
    async generatePresignedUrl(s3Key, expiresIn = 3600) {
        try {
            return await this.s3Service.generatePresignedUrl(s3Key, expiresIn);
        }
        catch (error) {
            console.error('Presigned URL generation error:', error);
            return null;
        }
    }
}
exports.FileUploadService = FileUploadService;
exports.fileUploadService = new FileUploadService();
//# sourceMappingURL=FileUploadService.js.map