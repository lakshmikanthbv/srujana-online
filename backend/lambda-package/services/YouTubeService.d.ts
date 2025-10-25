export interface YouTubeMetadata {
    title: string;
    thumbnail: string;
    duration?: number;
    channelName: string;
    videoId: string;
}
export interface YouTubeValidationResult {
    isValid: boolean;
    error?: string;
    metadata?: YouTubeMetadata;
}
export declare class YouTubeService {
    private readonly youtubeApiKey;
    private readonly apiBaseUrl;
    constructor();
    validateYouTubeUrl(url: string): {
        isValid: boolean;
        videoId?: string;
        error?: string;
    };
    extractVideoId(url: string): string | null;
    fetchVideoMetadata(videoId: string): Promise<YouTubeMetadata | null>;
    private parseDuration;
    validateAndFetchMetadata(url: string): Promise<YouTubeValidationResult>;
    generateEmbedUrl(videoId: string): string;
    generateWatchUrl(videoId: string): string;
    generateThumbnailUrl(videoId: string, quality?: 'default' | 'medium' | 'high' | 'maxres'): string;
    isApiConfigured(): boolean;
    formatDuration(seconds: number): string;
}
export declare const youTubeService: YouTubeService;
