import { APISong, CategoryStats, CreateSongRequest, ListSongsOptions, PaginatedResult, SearchQuery, UpdateSongRequest } from './DynamoDBModels';
export declare class DynamoDBSongService {
    private tableName;
    createSong(songData: CreateSongRequest, uploadedBy?: string): Promise<APISong>;
    getSong(songId: string): Promise<APISong | null>;
    updateSong(songId: string, updates: UpdateSongRequest, uploadedBy?: string): Promise<APISong>;
    deleteSong(songId: string): Promise<void>;
    listSongs(options?: ListSongsOptions): Promise<PaginatedResult<APISong>>;
    searchSongs(query: SearchQuery): Promise<PaginatedResult<APISong>>;
    getSongsByCategory(category: string, options?: ListSongsOptions): Promise<PaginatedResult<APISong>>;
    getSongsByUser(userId: string, options?: ListSongsOptions): Promise<PaginatedResult<APISong>>;
    getSongs(options?: ListSongsOptions & {
        search?: string;
    }): Promise<{
        songs: APISong[];
        total: number;
        hasMore: boolean;
        categories: CategoryStats[];
    }>;
    getCategoryStats(): Promise<CategoryStats[]>;
    private updateCategoryCount;
    private calculateRelevanceScore;
    batchGetSongs(songIds: string[]): Promise<APISong[]>;
    findSongByTitle(title: string): Promise<APISong | null>;
    findOrCreateSongForLyrics(title: string, category: string, description?: string): Promise<APISong>;
    toggleSongActive(songId: string): Promise<APISong>;
    addTagsToSong(songId: string, newTags: string[]): Promise<APISong>;
    removeTagsFromSong(songId: string, tagsToRemove: string[]): Promise<APISong>;
    getTotalSongsCount(): Promise<number>;
    getActiveSongsCount(): Promise<number>;
    updateSongMetadata(songId: string, type: 'song' | 'lyrics' | 'thumbnail', metadata: any): Promise<APISong>;
    refreshCategoryStats(): Promise<CategoryStats[]>;
}
export declare const dynamoDBSongService: DynamoDBSongService;
export default dynamoDBSongService;
