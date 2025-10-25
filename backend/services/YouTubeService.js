"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.youTubeService = exports.YouTubeService = void 0;
class YouTubeService {
    constructor() {
        this.apiBaseUrl = 'https://www.googleapis.com/youtube/v3';
        this.youtubeApiKey = process.env.YOUTUBE_API_KEY || '';
    }
    validateYouTubeUrl(url) {
        if (!url || typeof url !== 'string') {
            return {
                isValid: false,
                error: 'URL is required',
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
                    videoId: match[1],
                };
            }
        }
        return {
            isValid: false,
            error: 'Invalid YouTube URL format. Please provide a valid YouTube video URL.',
        };
    }
    extractVideoId(url) {
        const validation = this.validateYouTubeUrl(url);
        return validation.videoId || null;
    }
    async fetchVideoMetadata(videoId) {
        if (!this.youtubeApiKey) {
            console.warn('YouTube API key not configured. Metadata extraction disabled.');
            return null;
        }
        try {
            const response = await fetch(`${this.apiBaseUrl}/videos?id=${videoId}&key=${this.youtubeApiKey}&part=snippet,contentDetails`, {
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                },
                signal: AbortSignal.timeout(10000),
            });
            if (!response.ok) {
                console.error('YouTube API error:', response.status, response.statusText);
                return null;
            }
            const data = (await response.json());
            if (!data.items || data.items.length === 0) {
                console.error('Video not found or not accessible');
                return null;
            }
            const video = data.items[0];
            const snippet = video.snippet;
            const contentDetails = video.contentDetails;
            const duration = this.parseDuration(contentDetails.duration);
            const thumbnails = snippet.thumbnails;
            const thumbnail = thumbnails.maxres?.url ||
                thumbnails.high?.url ||
                thumbnails.medium?.url ||
                thumbnails.default?.url ||
                '';
            return {
                title: snippet.title || 'Unknown Title',
                thumbnail,
                duration,
                channelName: snippet.channelTitle || 'Unknown Channel',
                videoId,
            };
        }
        catch (error) {
            console.error('YouTube metadata fetch error:', error);
            return null;
        }
    }
    parseDuration(duration) {
        if (!duration)
            return undefined;
        const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
        if (!match)
            return undefined;
        const hours = parseInt(match[1] || '0', 10);
        const minutes = parseInt(match[2] || '0', 10);
        const seconds = parseInt(match[3] || '0', 10);
        return hours * 3600 + minutes * 60 + seconds;
    }
    async validateAndFetchMetadata(url) {
        const urlValidation = this.validateYouTubeUrl(url);
        if (!urlValidation.isValid) {
            return {
                isValid: false,
                error: urlValidation.error,
            };
        }
        const videoId = urlValidation.videoId;
        if (this.youtubeApiKey) {
            try {
                const metadata = await this.fetchVideoMetadata(videoId);
                if (metadata) {
                    return {
                        isValid: true,
                        metadata,
                    };
                }
                else {
                    return {
                        isValid: true,
                        metadata: {
                            title: 'YouTube Video',
                            thumbnail: '',
                            channelName: 'Unknown Channel',
                            videoId,
                        },
                    };
                }
            }
            catch (error) {
                console.error('Metadata fetch failed:', error);
                return {
                    isValid: true,
                    metadata: {
                        title: 'YouTube Video',
                        thumbnail: '',
                        channelName: 'Unknown Channel',
                        videoId,
                    },
                };
            }
        }
        return {
            isValid: true,
            metadata: {
                title: 'YouTube Video',
                thumbnail: '',
                channelName: 'Unknown Channel',
                videoId,
            },
        };
    }
    generateEmbedUrl(videoId) {
        return `https://www.youtube.com/embed/${videoId}`;
    }
    generateWatchUrl(videoId) {
        return `https://www.youtube.com/watch?v=${videoId}`;
    }
    generateThumbnailUrl(videoId, quality = 'high') {
        const qualityMap = {
            default: 'default',
            medium: 'mqdefault',
            high: 'hqdefault',
            maxres: 'maxresdefault',
        };
        return `https://img.youtube.com/vi/${videoId}/${qualityMap[quality]}.jpg`;
    }
    isApiConfigured() {
        return !!this.youtubeApiKey;
    }
    formatDuration(seconds) {
        if (seconds < 0)
            return '0:00';
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;
        if (hours > 0) {
            return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        }
        else {
            return `${minutes}:${secs.toString().padStart(2, '0')}`;
        }
    }
}
exports.YouTubeService = YouTubeService;
exports.youTubeService = new YouTubeService();
//# sourceMappingURL=YouTubeService.js.map