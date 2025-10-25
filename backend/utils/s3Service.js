"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.S3Service = exports.createS3Service = void 0;
const client_s3_1 = require("@aws-sdk/client-s3");
const s3_request_presigner_1 = require("@aws-sdk/s3-request-presigner");
const uuid_1 = require("uuid");
class S3Service {
    constructor(config) {
        const clientConfig = {
            region: config.region,
            maxAttempts: 3,
            requestTimeout: 30000,
            keepAlive: true,
            endpointDiscoveryEnabled: false,
        };
        if (config.accessKeyId && config.secretAccessKey) {
            clientConfig.credentials = {
                accessKeyId: config.accessKeyId,
                secretAccessKey: config.secretAccessKey,
            };
        }
        this.s3Client = new client_s3_1.S3Client(clientConfig);
        this.bucketName = config.bucketName;
        this.lyricsPrefix = config.lyricsPrefix;
    }
    validateImageFile(file) {
        const maxSize = 50 * 1024;
        const allowedMimeTypes = [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/gif',
            'image/webp',
        ];
        if (!allowedMimeTypes.includes(file.mimetype)) {
            return {
                isValid: false,
                error: 'Only image files (JPEG, PNG, GIF, WebP) are allowed',
            };
        }
        if (file.size > maxSize) {
            return {
                isValid: false,
                error: `File size must be under 50KB. Current size: ${Math.round(file.size / 1024)}KB`,
            };
        }
        return { isValid: true };
    }
    generateLyricsKey(songTitle, language, originalName) {
        const sanitizedTitle = songTitle
            .replace(/[^a-zA-Z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .toLowerCase();
        const fileExtension = originalName.split('.').pop()?.toLowerCase() || 'jpg';
        const uniqueId = (0, uuid_1.v4)().substring(0, 8);
        return `${this.lyricsPrefix}${sanitizedTitle}/${language}/${uniqueId}.${fileExtension}`;
    }
    async uploadFile(file, key, contentType, userId) {
        try {
            const metadata = {
                uploadedAt: new Date().toISOString(),
                contentType: contentType,
                fileSize: file.length.toString(),
            };
            if (userId) {
                metadata.uploadedBy = userId;
            }
            const command = new client_s3_1.PutObjectCommand({
                Bucket: this.bucketName,
                Key: key,
                Body: file,
                ContentType: contentType,
                ServerSideEncryption: 'AES256',
                Metadata: metadata,
                CacheControl: 'max-age=31536000, immutable',
                ContentDisposition: 'inline',
                ChecksumAlgorithm: 'CRC32',
                StorageClass: 'STANDARD',
                Tagging: 'Status=pending&Type=lyrics',
            });
            const uploadPromise = this.s3Client.send(command);
            const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error('S3 upload timeout')), 25000);
            });
            await Promise.race([uploadPromise, timeoutPromise]);
            const url = await this.generatePresignedUrl(key, 3600);
            return {
                key,
                url,
                size: file.length,
            };
        }
        catch (error) {
            console.error('S3 upload error:', error);
            if (error instanceof Error && error.message.includes('timeout')) {
                throw new Error('File upload timed out. Please try again.');
            }
            throw new Error('Failed to upload file to S3');
        }
    }
    async deleteFile(key) {
        try {
            const command = new client_s3_1.DeleteObjectCommand({
                Bucket: this.bucketName,
                Key: key,
            });
            await this.s3Client.send(command);
        }
        catch (error) {
            console.error('S3 delete error:', error);
            throw new Error('Failed to delete file from S3');
        }
    }
    async generatePresignedUrl(key, expiresIn = 3600) {
        try {
            const command = new client_s3_1.GetObjectCommand({
                Bucket: this.bucketName,
                Key: key,
            });
            const signedUrl = await (0, s3_request_presigner_1.getSignedUrl)(this.s3Client, command, {
                expiresIn,
            });
            return signedUrl;
        }
        catch (error) {
            console.error('S3 presigned URL error:', error);
            throw new Error('Failed to generate presigned URL');
        }
    }
    async fileExists(key) {
        try {
            const command = new client_s3_1.GetObjectCommand({
                Bucket: this.bucketName,
                Key: key,
            });
            await this.s3Client.send(command);
            return true;
        }
        catch (error) {
            return false;
        }
    }
    async getFileMetadata(key) {
        try {
            const command = new client_s3_1.GetObjectCommand({
                Bucket: this.bucketName,
                Key: key,
            });
            const response = await this.s3Client.send(command);
            return {
                size: response.ContentLength || 0,
                lastModified: response.LastModified || new Date(),
                contentType: response.ContentType || 'application/octet-stream',
            };
        }
        catch (error) {
            console.error('S3 metadata error:', error);
            return null;
        }
    }
}
exports.S3Service = S3Service;
const createS3Service = () => {
    const config = {
        region: process.env.AWS_REGION || 'ap-south-1',
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
        bucketName: process.env.S3_BUCKET_NAME || 'srujana-online-lyrics-dev-apsouth1',
        lyricsPrefix: process.env.S3_LYRICS_PREFIX || 'lyrics/',
    };
    if (!config.bucketName) {
        throw new Error('S3_BUCKET_NAME is required. Please check environment variables.');
    }
    if (!config.accessKeyId && !config.secretAccessKey) {
        console.log('Using AWS CLI credentials or IAM role for S3 access');
    }
    else if (!config.accessKeyId || !config.secretAccessKey) {
        throw new Error('Both AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be provided, or both should be empty to use AWS CLI credentials.');
    }
    return new S3Service(config);
};
exports.createS3Service = createS3Service;
//# sourceMappingURL=s3Service.js.map