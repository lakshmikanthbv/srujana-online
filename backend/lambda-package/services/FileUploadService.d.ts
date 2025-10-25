export type FileType = 'song' | 'lyrics' | 'thumbnail';
export interface FileMetadata {
    originalName: string;
    size: number;
    mimeType: string;
    key?: string;
    duration?: number;
    dimensions?: {
        width: number;
        height: number;
    };
    uploadedAt: Date;
}
export interface UploadResult {
    success: boolean;
    url?: string;
    key?: string;
    error?: string;
    metadata?: FileMetadata;
}
export interface ValidationResult {
    isValid: boolean;
    error?: string;
}
export interface UploadProgress {
    file: File | Express.Multer.File;
    progress: number;
    status: 'uploading' | 'completed' | 'error';
    url?: string;
    error?: string;
}
export declare class FileUploadService {
    private s3Service;
    constructor();
    validateFile(file: Express.Multer.File, type: FileType): ValidationResult;
    private generateS3Key;
    private extractFileMetadata;
    uploadSongFile(file: Express.Multer.File, songId: string): Promise<UploadResult>;
    uploadLyricsFile(file: Express.Multer.File, songId: string): Promise<UploadResult>;
    uploadThumbnailFile(file: Express.Multer.File, songId: string): Promise<UploadResult>;
    deleteFile(s3Key: string): Promise<boolean>;
    fileExists(s3Key: string): Promise<boolean>;
    getFileMetadata(s3Key: string): Promise<{
        size: number;
        lastModified: Date;
        contentType: string;
    } | null>;
    generatePresignedUrl(s3Key: string, expiresIn?: number): Promise<string | null>;
}
export declare const fileUploadService: FileUploadService;
