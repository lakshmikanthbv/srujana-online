"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBSearchService = exports.DynamoDBSearchService = void 0;
const DynamoDBModels_1 = require("./DynamoDBModels");
const DynamoDBTransformations_1 = require("./DynamoDBTransformations");
const DynamoDBPerformanceOptimizer_1 = require("./DynamoDBPerformanceOptimizer");
const DynamoDBService_1 = require("./DynamoDBService");
class DynamoDBSearchService {
    constructor() {
        this.tableName = DynamoDBModels_1.TABLE_NAMES.SONGS;
        this.searchCache = new Map();
        this.CACHE_TTL = 5 * 60 * 1000;
        this.MAX_CACHE_SIZE = 100;
        this.searchStats = {
            totalSearches: 0,
            cacheHits: 0,
            cacheMisses: 0,
            averageResponseTime: 0,
            popularTerms: new Map(),
        };
        this.dynamoUsage = {
            readCapacityUnits: 0,
            writeCapacityUnits: 0,
            scanOperations: 0,
            queryOperations: 0,
            lastReset: Date.now(),
        };
        this.FREE_TIER_LIMITS = {
            readCapacityUnits: 25 * 60 * 60 * 24 * 30,
            writeCapacityUnits: 25 * 60 * 60 * 24 * 30,
            storage: 25 * 1024 * 1024 * 1024,
        };
    }
    async advancedSearch(options) {
        const startTime = Date.now();
        const { searchTerm, categories = [], status = [], isActive = true, uploadedBy, sortOrder = 'desc', limit = 20, exclusiveStartKey, } = options;
        try {
            let results;
            let queryType = 'scan';
            if (categories.length === 1 && !searchTerm) {
                results = await this.querySingleCategory(categories[0], {
                    status: status[0],
                    isActive,
                    uploadedBy,
                    limit,
                    exclusiveStartKey,
                    sortOrder,
                });
                queryType = 'query';
            }
            else if (uploadedBy && !searchTerm) {
                results = await this.queryUserSongs(uploadedBy, {
                    category: categories[0],
                    status: status[0],
                    isActive,
                    limit,
                    exclusiveStartKey,
                    sortOrder,
                });
                queryType = 'query';
            }
            else {
                results = await this.performComplexSearch(options);
                queryType = 'scan';
            }
            results = await this.applyAdvancedFilters(results, options);
            const stats = await this.calculateSearchStats(results, Date.now() - startTime, queryType);
            return { results, stats };
        }
        catch (error) {
            throw new Error(`Advanced search failed: ${error.message}`);
        }
    }
    async searchByCategory(category, options = {}) {
        const { limit = 20, exclusiveStartKey, status, isActive = true, sortOrder = 'desc', } = options;
        try {
            if (category === 'All Categories' || !category) {
                return await this.performComplexSearch({
                    limit,
                    exclusiveStartKey,
                    isActive,
                    sortOrder,
                });
            }
            return await this.querySingleCategory(category, {
                status,
                isActive,
                limit,
                exclusiveStartKey,
                sortOrder,
            });
        }
        catch (error) {
            throw new Error(`Category search failed: ${error.message}`);
        }
    }
    async searchByText(query) {
        const { searchTerm, limit = 20, exclusiveStartKey, category, sortOrder = 'desc', } = query;
        if (!searchTerm || searchTerm.trim().length === 0) {
            throw new Error('Search term is required');
        }
        const startTime = Date.now();
        const cacheKey = !exclusiveStartKey ? this.generateCacheKey(searchTerm, {
            category,
            limit,
            sortOrder,
            includeInactive: false,
        }) : null;
        if (cacheKey) {
            const cachedResult = this.getCachedResult(cacheKey);
            if (cachedResult) {
                this.updateSearchStats(searchTerm, Date.now() - startTime, true);
                return cachedResult;
            }
        }
        try {
            let result;
            if (category) {
                const categoryResults = await this.querySingleCategory(category, {
                    limit: limit * 2,
                    exclusiveStartKey,
                    sortOrder,
                });
                const filteredSongs = categoryResults.items.filter((song) => this.matchesSearchTerm(song, searchTerm));
                const sortedSongs = this.sortByRelevance(filteredSongs, searchTerm);
                result = {
                    items: sortedSongs.slice(0, limit),
                    lastEvaluatedKey: categoryResults.lastEvaluatedKey,
                    hasMore: sortedSongs.length > limit || categoryResults.hasMore,
                    totalCount: filteredSongs.length,
                };
            }
            else {
                result = await this.performTextSearch(searchTerm, {
                    limit,
                    exclusiveStartKey,
                    sortOrder,
                });
            }
            if (cacheKey) {
                this.setCachedResult(cacheKey, result);
            }
            this.updateSearchStats(searchTerm, Date.now() - startTime, false);
            return result;
        }
        catch (error) {
            throw new Error(`Text search failed: ${error.message}`);
        }
    }
    async adminSearchByText(query) {
        const { searchTerm, limit = 20, exclusiveStartKey, category, sortOrder = 'desc', includeInactive = true, } = query;
        if (!searchTerm || searchTerm.trim().length === 0) {
            throw new Error('Search term is required');
        }
        const startTime = Date.now();
        const cacheKey = !exclusiveStartKey ? this.generateCacheKey(searchTerm, {
            category,
            limit,
            sortOrder,
            includeInactive,
        }) : null;
        if (cacheKey) {
            const cachedResult = this.getCachedResult(cacheKey);
            if (cachedResult) {
                this.updateSearchStats(searchTerm, Date.now() - startTime, true);
                return cachedResult;
            }
        }
        try {
            const result = await this.performAdminTextSearch(searchTerm, {
                limit,
                exclusiveStartKey,
                sortOrder,
                category,
                includeInactive,
            });
            if (cacheKey) {
                this.setCachedResult(cacheKey, result);
            }
            this.updateSearchStats(searchTerm, Date.now() - startTime, false);
            return result;
        }
        catch (error) {
            throw new Error(`Admin text search failed: ${error.message}`);
        }
    }
    async searchByTags(tags, options = {}) {
        const { limit = 20, exclusiveStartKey, category, isActive = true, sortOrder = 'desc', } = options;
        if (tags.length === 0) {
            throw new Error('At least one tag is required');
        }
        try {
            const filterConditions = [];
            const attributeNames = {};
            const attributeValues = {};
            tags.forEach((tag, index) => {
                const attrName = `#tag${index}`;
                const attrValue = `:tag${index}`;
                attributeNames[attrName] = 'tags';
                attributeValues[attrValue] = tag;
                filterConditions.push(`contains(${attrName}, ${attrValue})`);
            });
            if (isActive !== undefined) {
                attributeNames['#isActive'] = 'isActive';
                attributeValues[':isActive'] = isActive;
                filterConditions.push('#isActive = :isActive');
            }
            if (category) {
                attributeNames['#category'] = 'category';
                attributeValues[':category'] = category;
                filterConditions.push('#category = :category');
            }
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: this.tableName,
                FilterExpression: filterConditions.join(' AND '),
                ExpressionAttributeNames: attributeNames,
                ExpressionAttributeValues: attributeValues,
                Limit: limit,
                ExclusiveStartKey: exclusiveStartKey,
            });
            let songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
            songs = songs.sort((a, b) => {
                const matchCountA = this.countTagMatches(a.tags, tags);
                const matchCountB = this.countTagMatches(b.tags, tags);
                if (matchCountA !== matchCountB) {
                    return matchCountB - matchCountA;
                }
                const dateA = new Date(a.createdAt).getTime();
                const dateB = new Date(b.createdAt).getTime();
                return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
            });
            return {
                items: songs,
                lastEvaluatedKey: result.LastEvaluatedKey,
                hasMore: !!result.LastEvaluatedKey,
                totalCount: result.Count,
            };
        }
        catch (error) {
            throw new Error(`Tag search failed: ${error.message}`);
        }
    }
    async getPopularSongs(options = {}) {
        const { timeframe = 'month', category, limit = 20, exclusiveStartKey } = options;
        try {
            let dateThreshold = 0;
            const now = Math.floor(Date.now() / 1000);
            switch (timeframe) {
                case 'week':
                    dateThreshold = now - (7 * 24 * 60 * 60);
                    break;
                case 'month':
                    dateThreshold = now - (30 * 24 * 60 * 60);
                    break;
                case 'year':
                    dateThreshold = now - (365 * 24 * 60 * 60);
                    break;
                case 'all':
                default:
                    dateThreshold = 0;
                    break;
            }
            const filterConditions = ['#isActive = :isActive'];
            const attributeNames = { '#isActive': 'isActive' };
            const attributeValues = { ':isActive': true };
            if (dateThreshold > 0) {
                attributeNames['#createdAt'] = 'createdAt';
                attributeValues[':dateThreshold'] = dateThreshold;
                filterConditions.push('#createdAt >= :dateThreshold');
            }
            if (category) {
                attributeNames['#category'] = 'category';
                attributeValues[':category'] = category;
                filterConditions.push('#category = :category');
            }
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: this.tableName,
                FilterExpression: filterConditions.join(' AND '),
                ExpressionAttributeNames: attributeNames,
                ExpressionAttributeValues: attributeValues,
                Limit: limit * 2,
                ExclusiveStartKey: exclusiveStartKey,
            });
            let songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
            songs = songs.sort((a, b) => {
                const dateA = new Date(a.createdAt).getTime();
                const dateB = new Date(b.createdAt).getTime();
                return dateB - dateA;
            });
            return {
                items: songs.slice(0, limit),
                lastEvaluatedKey: result.LastEvaluatedKey,
                hasMore: songs.length > limit || !!result.LastEvaluatedKey,
                totalCount: result.Count,
            };
        }
        catch (error) {
            throw new Error(`Failed to get popular songs: ${error.message}`);
        }
    }
    async getSearchSuggestions(partialTerm, limit = 10) {
        if (!partialTerm || partialTerm.trim().length < 2) {
            return [];
        }
        try {
            const term = partialTerm.toLowerCase().trim();
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: this.tableName,
                FilterExpression: '(contains(#title, :term) OR contains(#titleKannada, :term)) AND #isActive = :isActive',
                ExpressionAttributeNames: {
                    '#title': 'title',
                    '#titleKannada': 'titleKannada',
                    '#isActive': 'isActive',
                },
                ExpressionAttributeValues: {
                    ':term': term,
                    ':isActive': true,
                },
                ProjectionExpression: 'title, titleKannada, tags',
                Limit: limit * 3,
            });
            const suggestions = new Set();
            result.Items?.forEach((item) => {
                if (item.title && item.title.toLowerCase().includes(term)) {
                    suggestions.add(item.title);
                }
                if (item.titleKannada && item.titleKannada.toLowerCase().includes(term)) {
                    suggestions.add(item.titleKannada);
                }
                if (item.tags) {
                    item.tags.forEach((tag) => {
                        if (tag.toLowerCase().includes(term)) {
                            suggestions.add(tag);
                        }
                    });
                }
            });
            return Array.from(suggestions).slice(0, limit);
        }
        catch (error) {
            throw new Error(`Failed to get search suggestions: ${error.message}`);
        }
    }
    generateCacheKey(searchTerm, options) {
        const normalizedTerm = searchTerm.toLowerCase().trim();
        const optionsStr = JSON.stringify({
            category: options.category,
            limit: options.limit,
            sortOrder: options.sortOrder,
            includeInactive: options.includeInactive,
        });
        return `${normalizedTerm}:${optionsStr}`;
    }
    getCachedResult(cacheKey) {
        const cached = this.searchCache.get(cacheKey);
        if (!cached) {
            return null;
        }
        if (Date.now() - cached.timestamp > cached.ttl) {
            this.searchCache.delete(cacheKey);
            return null;
        }
        return cached.result;
    }
    setCachedResult(cacheKey, result) {
        if (this.searchCache.size >= this.MAX_CACHE_SIZE) {
            const oldestKey = this.searchCache.keys().next().value;
            if (oldestKey) {
                this.searchCache.delete(oldestKey);
            }
        }
        this.searchCache.set(cacheKey, {
            result: { ...result },
            timestamp: Date.now(),
            ttl: this.CACHE_TTL,
        });
    }
    updateSearchStats(searchTerm, responseTime, cacheHit) {
        this.searchStats.totalSearches++;
        if (cacheHit) {
            this.searchStats.cacheHits++;
        }
        else {
            this.searchStats.cacheMisses++;
        }
        const totalTime = this.searchStats.averageResponseTime * (this.searchStats.totalSearches - 1) + responseTime;
        this.searchStats.averageResponseTime = totalTime / this.searchStats.totalSearches;
        const normalizedTerm = searchTerm.toLowerCase().trim();
        const currentCount = this.searchStats.popularTerms.get(normalizedTerm) || 0;
        this.searchStats.popularTerms.set(normalizedTerm, currentCount + 1);
        if (this.searchStats.popularTerms.size > 50) {
            const sortedTerms = Array.from(this.searchStats.popularTerms.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 50);
            this.searchStats.popularTerms.clear();
            sortedTerms.forEach(([term, count]) => {
                this.searchStats.popularTerms.set(term, count);
            });
        }
    }
    trackDynamoUsage(operation, itemCount = 0) {
        const now = Date.now();
        const monthsSinceReset = (now - this.dynamoUsage.lastReset) / (30 * 24 * 60 * 60 * 1000);
        if (monthsSinceReset >= 1) {
            this.dynamoUsage.readCapacityUnits = 0;
            this.dynamoUsage.writeCapacityUnits = 0;
            this.dynamoUsage.scanOperations = 0;
            this.dynamoUsage.queryOperations = 0;
            this.dynamoUsage.lastReset = now;
        }
        const estimatedRCU = Math.ceil(itemCount / 4);
        this.dynamoUsage.readCapacityUnits += estimatedRCU;
        if (operation === 'scan') {
            this.dynamoUsage.scanOperations++;
        }
        else {
            this.dynamoUsage.queryOperations++;
        }
    }
    getDynamoUsageStats() {
        const readCapacityPercent = (this.dynamoUsage.readCapacityUnits / this.FREE_TIER_LIMITS.readCapacityUnits) * 100;
        const recommendations = [];
        if (readCapacityPercent > 80) {
            recommendations.push('Consider implementing more aggressive caching to reduce DynamoDB reads');
        }
        if (this.dynamoUsage.scanOperations > 1000) {
            recommendations.push('High number of scan operations detected. Consider using GSI queries where possible');
        }
        if (this.searchStats.cacheHits / this.searchStats.totalSearches < 0.3) {
            recommendations.push('Low cache hit rate. Consider increasing cache TTL or size');
        }
        return {
            readCapacityUnits: this.dynamoUsage.readCapacityUnits,
            scanOperations: this.dynamoUsage.scanOperations,
            queryOperations: this.dynamoUsage.queryOperations,
            freeTierUsagePercent: {
                readCapacity: Math.round(readCapacityPercent * 100) / 100,
            },
            recommendations,
        };
    }
    getSearchAnalytics() {
        const cacheHitRate = this.searchStats.totalSearches > 0
            ? (this.searchStats.cacheHits / this.searchStats.totalSearches) * 100
            : 0;
        const popularTerms = Array.from(this.searchStats.popularTerms.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([term, count]) => ({ term, count }));
        return {
            totalSearches: this.searchStats.totalSearches,
            cacheHitRate: Math.round(cacheHitRate * 100) / 100,
            averageResponseTime: Math.round(this.searchStats.averageResponseTime * 100) / 100,
            popularTerms,
            dynamoUsage: this.getDynamoUsageStats(),
        };
    }
    clearCache() {
        this.searchCache.clear();
    }
    async querySingleCategory(category, options) {
        const { status, isActive, limit = 20, exclusiveStartKey, sortOrder = 'desc' } = options;
        const categoryGSI = (0, DynamoDBTransformations_1.generateCategoryGSIKeys)(category, 0);
        const queryParams = {
            TableName: this.tableName,
            IndexName: 'GSI1-CategoryIndex',
            KeyConditionExpression: 'GSI1PK = :categoryPK',
            ExpressionAttributeValues: {
                ':categoryPK': categoryGSI.GSI1PK,
            },
            ScanIndexForward: sortOrder === 'asc',
            Limit: limit,
            ExclusiveStartKey: exclusiveStartKey,
            ...(0, DynamoDBTransformations_1.buildSongFilterExpression)({ status, isActive }),
        };
        const cacheKey = exclusiveStartKey ? undefined : `categoryQuery:${category}:${limit}:${sortOrder}:${JSON.stringify({ status, isActive })}`;
        const { result } = await DynamoDBPerformanceOptimizer_1.dynamoDBPerformanceOptimizer.executeOptimizedQuery('query', queryParams, cacheKey, {
            expectedResultSize: limit > 50 ? 'large' : 'small',
            frequentlyAccessed: !exclusiveStartKey,
            category: category
        });
        this.trackDynamoUsage('query', result.Items?.length || 0);
        const songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
        return {
            items: songs,
            lastEvaluatedKey: result.LastEvaluatedKey,
            hasMore: !!result.LastEvaluatedKey,
            totalCount: result.Count,
        };
    }
    async queryUserSongs(userId, options) {
        const { category, status, isActive, limit = 20, exclusiveStartKey, sortOrder = 'desc' } = options;
        const result = await DynamoDBService_1.dynamoDBConnection.query({
            TableName: this.tableName,
            IndexName: 'GSI2-UserIndex',
            KeyConditionExpression: 'GSI2PK = :userPK',
            ExpressionAttributeValues: {
                ':userPK': `USER#${userId}`,
            },
            ScanIndexForward: sortOrder === 'asc',
            Limit: limit,
            ExclusiveStartKey: exclusiveStartKey,
            ...(0, DynamoDBTransformations_1.buildSongFilterExpression)({ category, status, isActive }),
        });
        const songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
        return {
            items: songs,
            lastEvaluatedKey: result.LastEvaluatedKey,
            hasMore: !!result.LastEvaluatedKey,
            totalCount: result.Count,
        };
    }
    async performTextSearch(searchTerm, options) {
        const { limit = 20, exclusiveStartKey } = options;
        const scanLimit = Math.min(limit * 3, 100);
        const result = await DynamoDBService_1.dynamoDBConnection.scan({
            TableName: this.tableName,
            FilterExpression: '#isActive = :isActive',
            ExpressionAttributeNames: {
                '#isActive': 'isActive',
            },
            ExpressionAttributeValues: {
                ':isActive': true,
            },
            Limit: scanLimit,
            ExclusiveStartKey: exclusiveStartKey,
            ConsistentRead: false,
        });
        this.trackDynamoUsage('scan', result.Items?.length || 0);
        let songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
        songs = songs.filter((song) => this.matchesSearchTerm(song, searchTerm));
        songs = this.sortByRelevance(songs, searchTerm);
        return {
            items: songs.slice(0, limit),
            lastEvaluatedKey: result.LastEvaluatedKey,
            hasMore: songs.length > limit || !!result.LastEvaluatedKey,
            totalCount: songs.length,
        };
    }
    async performAdminTextSearch(searchTerm, options) {
        const { limit = 20, exclusiveStartKey, category, includeInactive = true } = options;
        const scanLimit = Math.min(limit * 3, 150);
        const filterConditions = [];
        const attributeNames = {};
        const attributeValues = {};
        if (!includeInactive) {
            attributeNames['#isActive'] = 'isActive';
            attributeValues[':isActive'] = true;
            filterConditions.push('#isActive = :isActive');
        }
        if (category && category !== 'All Categories') {
            attributeNames['#category'] = 'category';
            attributeValues[':category'] = category;
            filterConditions.push('#category = :category');
        }
        const scanParams = {
            TableName: this.tableName,
            Limit: scanLimit,
            ExclusiveStartKey: exclusiveStartKey,
            ConsistentRead: false,
        };
        if (filterConditions.length > 0) {
            scanParams.FilterExpression = filterConditions.join(' AND ');
            scanParams.ExpressionAttributeNames = attributeNames;
            scanParams.ExpressionAttributeValues = attributeValues;
        }
        const result = await DynamoDBService_1.dynamoDBConnection.scan(scanParams);
        this.trackDynamoUsage('scan', result.Items?.length || 0);
        let songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
        songs = songs.filter((song) => this.matchesSearchTerm(song, searchTerm));
        songs = this.sortByRelevance(songs, searchTerm);
        return {
            items: songs.slice(0, limit),
            lastEvaluatedKey: result.LastEvaluatedKey,
            hasMore: songs.length > limit || !!result.LastEvaluatedKey,
            totalCount: songs.length,
        };
    }
    async performComplexSearch(options) {
        const { limit = 20, exclusiveStartKey, isActive = true } = options;
        const result = await DynamoDBService_1.dynamoDBConnection.scan({
            TableName: this.tableName,
            FilterExpression: '#isActive = :isActive',
            ExpressionAttributeNames: {
                '#isActive': 'isActive',
            },
            ExpressionAttributeValues: {
                ':isActive': isActive,
            },
            Limit: limit,
            ExclusiveStartKey: exclusiveStartKey,
        });
        const songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
        return {
            items: songs,
            lastEvaluatedKey: result.LastEvaluatedKey,
            hasMore: !!result.LastEvaluatedKey,
            totalCount: result.Count,
        };
    }
    async applyAdvancedFilters(results, options) {
        let filteredSongs = results.items;
        if (options.hasAudio !== undefined) {
            filteredSongs = filteredSongs.filter(song => options.hasAudio ? !!song.songFileUrl : !song.songFileUrl);
        }
        if (options.hasVideo !== undefined) {
            filteredSongs = filteredSongs.filter(song => options.hasVideo ? !!song.youtubeUrl : !song.youtubeUrl);
        }
        if (options.hasLyrics !== undefined) {
            filteredSongs = filteredSongs.filter(song => options.hasLyrics ? !!(song.lyricsFileUrl || song.lyrics || song.lyricsImages) :
                !(song.lyricsFileUrl || song.lyrics || song.lyricsImages));
        }
        if (options.dateRange) {
            const { start, end } = options.dateRange;
            filteredSongs = filteredSongs.filter(song => {
                const songDate = new Date(song.createdAt);
                return songDate >= start && songDate <= end;
            });
        }
        if (options.tags && options.tags.length > 0) {
            filteredSongs = filteredSongs.filter(song => options.tags.some(tag => song.tags.some(songTag => songTag.toLowerCase().includes(tag.toLowerCase()))));
        }
        return {
            ...results,
            items: filteredSongs,
            totalCount: filteredSongs.length,
        };
    }
    async calculateSearchStats(results, executionTime, queryType) {
        const categoryBreakdown = {};
        const statusBreakdown = {};
        results.items.forEach(song => {
            categoryBreakdown[song.category] = (categoryBreakdown[song.category] || 0) + 1;
            statusBreakdown[song.status] = (statusBreakdown[song.status] || 0) + 1;
        });
        return {
            totalResults: results.totalCount || results.items.length,
            categoryBreakdown,
            statusBreakdown,
            executionTime,
            queryType,
        };
    }
    matchesSearchTerm(song, searchTerm) {
        const term = searchTerm.toLowerCase().trim();
        if (!term)
            return true;
        return (song.title.toLowerCase().includes(term) ||
            (song.titleKannada && song.titleKannada.toLowerCase().includes(term)) ||
            (song.description && song.description.toLowerCase().includes(term)) ||
            song.tags.some(tag => tag.toLowerCase().includes(term)));
    }
    sortByRelevance(songs, searchTerm) {
        return songs.sort((a, b) => {
            const scoreA = this.calculateRelevanceScore(a, searchTerm);
            const scoreB = this.calculateRelevanceScore(b, searchTerm);
            if (scoreA !== scoreB) {
                return scoreB - scoreA;
            }
            const dateA = new Date(a.createdAt).getTime();
            const dateB = new Date(b.createdAt).getTime();
            return dateB - dateA;
        });
    }
    calculateRelevanceScore(song, searchTerm) {
        const term = searchTerm.toLowerCase().trim();
        if (!term)
            return 0;
        let score = 0;
        if (song.title.toLowerCase() === term) {
            score += 100;
        }
        else if (song.title.toLowerCase().includes(term)) {
            score += 50;
            if (song.title.toLowerCase().startsWith(term)) {
                score += 25;
            }
            const titleWords = song.title.toLowerCase().split(/\s+/);
            if (titleWords.some(word => word === term)) {
                score += 15;
            }
        }
        if (song.titleKannada) {
            if (song.titleKannada.toLowerCase() === term) {
                score += 80;
            }
            else if (song.titleKannada.toLowerCase().includes(term)) {
                score += 40;
                if (song.titleKannada.toLowerCase().startsWith(term)) {
                    score += 20;
                }
            }
        }
        if (song.description && song.description.toLowerCase().includes(term)) {
            score += 15;
            const descWords = song.description.toLowerCase().split(/\s+/);
            if (descWords.some(word => word === term)) {
                score += 10;
            }
        }
        const matchingTags = song.tags.filter(tag => tag.toLowerCase().includes(term));
        score += matchingTags.length * 8;
        const exactTagMatches = song.tags.filter(tag => tag.toLowerCase() === term);
        score += exactTagMatches.length * 12;
        if (song.category.toLowerCase().includes(term)) {
            score += 5;
        }
        if (song.title.length > 50) {
            score *= 0.9;
        }
        return score;
    }
    countTagMatches(songTags, searchTags) {
        return searchTags.filter(searchTag => songTags.some(songTag => songTag.toLowerCase().includes(searchTag.toLowerCase()))).length;
    }
}
exports.DynamoDBSearchService = DynamoDBSearchService;
exports.dynamoDBSearchService = new DynamoDBSearchService();
exports.default = exports.dynamoDBSearchService;
//# sourceMappingURL=DynamoDBSearchService.js.map