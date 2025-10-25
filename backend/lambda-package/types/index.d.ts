import { Request } from 'express';
export interface IUser {
    _id: string;
    name: string;
    email: string;
    password: string;
    role: 'student' | 'admin';
    favorites: string[];
    createdAt: Date;
    updatedAt: Date;
}
export interface IUserMethods {
    comparePassword(candidatePassword: string): Promise<boolean>;
    toJSON(): Omit<IUser, 'password'>;
}
export type UserDocument = IUser & IUserMethods;
export interface ISong {
    _id: string;
    title: string;
    titleKannada?: string;
    category: 'Bhava Geete' | 'Janapada Geete' | 'Devara Naama' | 'Tatva Geete' | 'Desha Bhakti Geete' | 'Others';
    description?: string;
    tags: string[];
    songFileUrl?: string;
    youtubeUrl?: string;
    lyricsFileUrl?: string;
    thumbnailUrl?: string;
    lastUpdatedDate: Date;
    songFileMetadata?: {
        originalName: string;
        size: number;
        mimeType: string;
        duration?: number;
    };
    lyricsFileMetadata?: {
        originalName: string;
        size: number;
        mimeType: string;
        dimensions?: {
            width: number;
            height: number;
        };
    };
    thumbnailFileMetadata?: {
        originalName: string;
        size: number;
        mimeType: string;
        dimensions?: {
            width: number;
            height: number;
        };
    };
    youtubeMetadata?: {
        title: string;
        thumbnail: string;
        duration?: number;
        channelName: string;
    };
    lyrics?: string;
    lyricsImages?: {
        english?: string;
        kannada?: string;
    };
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}
export interface ILyricsUpload {
    _id: string;
    songTitle: string;
    language: 'english' | 'kannada';
    uploadedBy: string;
    fileName: string;
    s3Key: string;
    s3Url: string;
    fileSize: number;
    mimeType: string;
    status: 'pending' | 'approved' | 'rejected';
    reviewedBy?: string;
    reviewedAt?: Date;
    rejectionReason?: string;
    isReplacement: boolean;
    replacedLyricsId?: string;
    createdAt: Date;
    updatedAt: Date;
}
export interface AuthenticatedRequest extends Request {
    user?: {
        id: string;
        email: string;
        role: string;
    };
}
export interface ApiResponse<T = any> {
    success: boolean;
    data?: T;
    message?: string;
    error?: {
        message: string;
        code: string;
    };
}
export interface LoginCredentials {
    email: string;
    password: string;
}
export interface RegisterData {
    name: string;
    email: string;
    password: string;
}
export interface JwtPayload {
    id: string;
    email: string;
    role: string;
}
export interface PaginationQuery {
    page?: number;
    limit?: number;
}
export interface SongQuery extends PaginationQuery {
    category?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}
export interface UploadLyricsRequest {
    songTitle: string;
    language: 'english' | 'kannada';
    isReplacement?: boolean;
    replacedLyricsId?: string;
}
export interface UploadLyricsResponse {
    success: boolean;
    upload: ILyricsUpload;
    message: string;
    requiresApproval: boolean;
}
export interface ApproveLyricsRequest {
    approved: boolean;
    rejectionReason?: string;
}
export interface ApproveLyricsResponse {
    success: boolean;
    upload: ILyricsUpload;
    song?: ISong;
}
export interface LyricsUploadQuery extends PaginationQuery {
    status?: 'pending' | 'approved' | 'rejected';
    songTitle?: string;
    language?: 'english' | 'kannada';
    uploadedBy?: string;
}
export interface SearchSongsQuery {
    query: string;
    category?: string;
    includeWithoutAudio?: boolean;
}
export interface SearchResult {
    song: ISong;
    matchType: 'title' | 'artist' | 'lyrics';
}
export interface SearchSongsResponse {
    success: boolean;
    results: SearchResult[];
}
