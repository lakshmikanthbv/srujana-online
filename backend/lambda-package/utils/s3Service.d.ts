interface S3Config {
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucketName: string;
    lyricsPrefix: string;
}
interface UploadResult {
    key: string;
    url: string;
    size: number;
}
interface FileValidationResult {
    isValid: boolean;
    error?: string;
}
declare class S3Service {
    private s3Client;
    private bucketName;
    private lyricsPrefix;
    constructor(config: S3Config);
    validateImageFile(file: Express.Multer.File): FileValidationResult;
    generateLyricsKey(songTitle: string, language: 'english' | 'kannada', originalName: string): string;
    uploadFile(file: Buffer, key: string, contentType: string, userId?: string): Promise<UploadResult>;
    deleteFile(key: string): Promise<void>;
    generatePresignedUrl(key: string, expiresIn?: number): Promise<string>;
    fileExists(key: string): Promise<boolean>;
    getFileMetadata(key: string): Promise<{
        size: number;
        lastModified: Date;
        contentType: string;
    } | null>;
}
declare const createS3Service: () => S3Service;
export { createS3Service, S3Service };
export type { FileValidationResult, UploadResult };
