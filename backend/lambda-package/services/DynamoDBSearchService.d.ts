import { APISong, ListSongsOptions, PaginatedResult, SearchQuery, SongCategory, SongStatus } from './DynamoDBModels';
export interface AdvancedSearchOptions {
    searchTerm?: string;
    categories?: SongCategory[];
    status?: SongStatus[];
    isActive?: boolean;
    uploadedBy?: string;
    tags?: string[];
    hasAudio?: boolean;
    hasVideo?: boolean;
    hasLyrics?: boolean;
    dateRange?: {
        start: Date;
        end: Date;
    };
    sortBy?: 'relevance' | 'date' | 'title' | 'category';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
    exclusiveStartKey?: any;
}
export interface SearchStats {
    totalResults: number;
    categoryBreakdown: Record<string, number>;
    statusBreakdown: Record<string, number>;
    executionTime: number;
    queryType: 'scan' | 'query' | 'batch';
}
export declare class DynamoDBSearchService {
    private tableName;
    private searchCache;
    private readonly CACHE_TTL;
    private readonly MAX_CACHE_SIZE;
    private searchStats;
    private dynamoUsage;
    private readonly FREE_TIER_LIMITS;
    advancedSearch(options: AdvancedSearchOptions): Promise<{
        results: PaginatedResult<APISong>;
        stats: SearchStats;
    }>;
    searchByCategory(category: SongCategory, options?: ListSongsOptions): Promise<PaginatedResult<APISong>>;
    searchByText(query: SearchQuery): Promise<PaginatedResult<APISong>>;
    adminSearchByText(query: SearchQuery & {
        includeInactive?: boolean;
    }): Promise<PaginatedResult<APISong>>;
    searchByTags(tags: string[], options?: ListSongsOptions): Promise<PaginatedResult<APISong>>;
    getPopularSongs(options?: {
        timeframe?: 'week' | 'month' | 'year' | 'all';
        category?: SongCategory;
        limit?: number;
        exclusiveStartKey?: any;
    }): Promise<PaginatedResult<APISong>>;
    getSearchSuggestions(partialTerm: string, limit?: number): Promise<string[]>;
    private generateCacheKey;
    private getCachedResult;
    private setCachedResult;
    private updateSearchStats;
    private trackDynamoUsage;
    getDynamoUsageStats(): {
        readCapacityUnits: number;
        scanOperations: number;
        queryOperations: number;
        freeTierUsagePercent: {
            readCapacity: number;
        };
        recommendations: string[];
    };
    getSearchAnalytics(): {
        totalSearches: number;
        cacheHitRate: number;
        averageResponseTime: number;
        popularTerms: Array<{
            term: string;
            count: number;
        }>;
        dynamoUsage: {
            readCapacityUnits: number;
            scanOperations: number;
            queryOperations: number;
            freeTierUsagePercent: {
                readCapacity: number;
            };
            recommendations: string[];
        };
    };
    clearCache(): void;
    private querySingleCategory;
    private queryUserSongs;
    private performTextSearch;
    private performAdminTextSearch;
    private performComplexSearch;
    private applyAdvancedFilters;
    private calculateSearchStats;
    private matchesSearchTerm;
    private sortByRelevance;
    private calculateRelevanceScore;
    private countTagMatches;
}
export declare const dynamoDBSearchService: DynamoDBSearchService;
export default dynamoDBSearchService;
