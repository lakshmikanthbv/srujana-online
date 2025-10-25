export declare const TABLE_NAMES: {
    readonly SONGS: `${string}-Songs`;
    readonly USERS: `${string}-Users`;
    readonly CATEGORIES: `${string}-Categories`;
};
export declare const SONG_CATEGORIES: readonly ["Bhava Geete", "Janapada Geete", "Devara Naama", "Tatva Geete", "Desha Bhakti Geete", "Others"];
export type SongCategory = typeof SONG_CATEGORIES[number];
export declare const SONG_STATUS: readonly ["draft", "published", "archived"];
export type SongStatus = typeof SONG_STATUS[number];
export declare const USER_ROLES: readonly ["student", "admin"];
export type UserRole = typeof USER_ROLES[number];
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
}
export interface YouTubeMetadata {
    title: string;
    thumbnail: string;
    duration?: number;
    channelName: string;
    videoId: string;
}
export interface DynamoSongItem {
    PK: string;
    SK: string;
    title: string;
    titleKannada?: string;
    category: SongCategory;
    description?: string;
    tags: string[];
    songFileUrl?: string;
    youtubeUrl?: string;
    lyricsFileUrl?: string;
    thumbnailUrl?: string;
    songFileMetadata?: FileMetadata;
    lyricsFileMetadata?: FileMetadata;
    thumbnailFileMetadata?: FileMetadata;
    youtubeMetadata?: YouTubeMetadata;
    lyrics?: string;
    lyricsImages?: {
        english?: string;
        kannada?: string;
    };
    status: SongStatus;
    isActive: boolean;
    uploadedBy?: string;
    createdAt: number;
    updatedAt: number;
    lastUpdatedDate: number;
    GSI1PK: string;
    GSI1SK: string;
    GSI2PK?: string;
    GSI2SK?: string;
}
export interface DynamoUserItem {
    PK: string;
    SK: string;
    name: string;
    email: string;
    password: string;
    role: UserRole;
    favorites: string[];
    createdAt: number;
    updatedAt: number;
    lastLogin?: number;
    GSI1PK: string;
    GSI1SK: string;
}
export interface DynamoCategoryItem {
    PK: string;
    SK: string;
    songCount: number;
    lastUpdated: number;
    isActive: boolean;
}
export interface APISong {
    _id: string;
    title: string;
    titleKannada?: string;
    category: SongCategory;
    description?: string;
    tags: string[];
    songFileUrl?: string;
    youtubeUrl?: string;
    lyricsFileUrl?: string;
    thumbnailUrl?: string;
    songFileMetadata?: FileMetadata;
    lyricsFileMetadata?: FileMetadata;
    thumbnailFileMetadata?: FileMetadata;
    youtubeMetadata?: YouTubeMetadata;
    lyrics?: string;
    lyricsImages?: {
        english?: string;
        kannada?: string;
    };
    status: SongStatus;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    lastUpdatedDate: Date;
}
export interface APIUser {
    _id: string;
    name: string;
    email: string;
    role: UserRole;
    favorites: string[];
    createdAt: Date;
    updatedAt: Date;
}
export interface CreateSongRequest {
    title: string;
    titleKannada?: string;
    category: SongCategory;
    description?: string;
    tags?: string[];
    songFileUrl?: string;
    youtubeUrl?: string;
    lyricsFileUrl?: string;
    thumbnailUrl?: string;
    songFileMetadata?: FileMetadata;
    lyricsFileMetadata?: FileMetadata;
    thumbnailFileMetadata?: FileMetadata;
    youtubeMetadata?: YouTubeMetadata;
    lyrics?: string;
    lyricsImages?: {
        english?: string;
        kannada?: string;
    };
    status?: SongStatus;
    uploadedBy?: string;
}
export interface UpdateSongRequest {
    title?: string;
    titleKannada?: string;
    category?: SongCategory;
    description?: string;
    tags?: string[];
    songFileUrl?: string;
    youtubeUrl?: string;
    lyricsFileUrl?: string;
    thumbnailUrl?: string;
    songFileMetadata?: FileMetadata;
    lyricsFileMetadata?: FileMetadata;
    thumbnailFileMetadata?: FileMetadata;
    youtubeMetadata?: YouTubeMetadata;
    lyrics?: string;
    lyricsImages?: {
        english?: string;
        kannada?: string;
    };
    status?: SongStatus;
    isActive?: boolean;
}
export interface CreateUserRequest {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
}
export interface UpdateUserRequest {
    name?: string;
    email?: string;
    password?: string;
    role?: UserRole;
    favorites?: string[];
}
export interface PaginationOptions {
    limit?: number;
    exclusiveStartKey?: any;
    sortOrder?: 'asc' | 'desc';
}
export interface ListSongsOptions extends PaginationOptions {
    category?: string;
    status?: SongStatus;
    isActive?: boolean;
    uploadedBy?: string;
}
export interface SearchQuery extends PaginationOptions {
    searchTerm: string;
    category?: string;
    status?: SongStatus;
    isActive?: boolean;
}
export interface PaginatedResult<T> {
    items: T[];
    lastEvaluatedKey?: any;
    hasMore: boolean;
    totalCount?: number;
}
export interface CategoryStats {
    category: string;
    songCount: number;
    lastUpdated: Date;
    isActive: boolean;
}
export declare function validateSongCategory(category: string): category is SongCategory;
export declare function validateSongStatus(status: string): status is SongStatus;
export declare function validateUserRole(role: string): role is UserRole;
export declare function validateEmail(email: string): boolean;
export declare function validateYouTubeUrl(url: string): boolean;
export declare function validateUrl(url: string): boolean;
export declare function generateSongId(): string;
export declare function generateUserId(): string;
export declare function getCurrentTimestamp(): number;
export declare function timestampToDate(timestamp: number): Date;
export declare function dateToTimestamp(date: Date): number;
export declare function generateCategoryGSIKeys(category: string, createdAt: number): {
    GSI1PK: string;
    GSI1SK: string;
};
export declare function generateUserGSIKeys(userId: string, createdAt: number): {
    GSI2PK: string;
    GSI2SK: string;
};
export declare function generateEmailGSIKeys(email: string): {
    GSI1PK: string;
    GSI1SK: string;
};
export declare function validateSongContent(song: CreateSongRequest | UpdateSongRequest): {
    isValid: boolean;
    errors: string[];
};
export declare function validateSongData(song: CreateSongRequest): {
    isValid: boolean;
    errors: string[];
};
export declare function validateUserData(user: CreateUserRequest): {
    isValid: boolean;
    errors: string[];
};
