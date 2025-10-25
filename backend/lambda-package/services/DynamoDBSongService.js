"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBSongService = exports.DynamoDBSongService = void 0;
const DynamoDBErrorHandler_1 = require("./DynamoDBErrorHandler");
const DynamoDBModels_1 = require("./DynamoDBModels");
const DynamoDBTransformations_1 = require("./DynamoDBTransformations");
const DynamoDBPerformanceOptimizer_1 = require("./DynamoDBPerformanceOptimizer");
const DynamoDBService_1 = require("./DynamoDBService");
class DynamoDBSongService {
    constructor() {
        this.tableName = DynamoDBModels_1.TABLE_NAMES.SONGS;
    }
    async createSong(songData, uploadedBy) {
        const validation = (0, DynamoDBModels_1.validateSongData)(songData);
        if (!validation.isValid) {
            throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
        }
        const context = {
            operation: 'createSong',
            tableName: this.tableName,
            itemId: songData.title,
            userId: uploadedBy,
            timestamp: Date.now()
        };
        return await DynamoDBErrorHandler_1.dynamoDBErrorHandler.executeWithRetry(async () => {
            const dynamoItem = (0, DynamoDBTransformations_1.createSongRequestToDynamoItem)(songData, uploadedBy);
            await DynamoDBService_1.dynamoDBConnection.put({
                TableName: this.tableName,
                Item: dynamoItem,
                ConditionExpression: 'attribute_not_exists(PK)',
            });
            await this.updateCategoryCount(songData.category, 1);
            return (0, DynamoDBTransformations_1.dynamoItemToAPISong)(dynamoItem);
        }, context, {
            maxRetries: 2,
            retryDelay: 1000,
            fallbackStrategy: 'skip'
        });
    }
    async getSong(songId) {
        const context = {
            operation: 'getSong',
            tableName: this.tableName,
            itemId: songId,
            timestamp: Date.now()
        };
        return await DynamoDBErrorHandler_1.dynamoDBErrorHandler.executeWithRetry(async () => {
            const result = await DynamoDBService_1.dynamoDBConnection.get({
                TableName: this.tableName,
                Key: {
                    PK: songId,
                    SK: 'SONG',
                },
            });
            if (!result.Item) {
                return null;
            }
            return (0, DynamoDBTransformations_1.dynamoItemToAPISong)(result.Item);
        }, context, {
            maxRetries: 3,
            retryDelay: 500,
            fallbackStrategy: 'cache'
        });
    }
    async updateSong(songId, updates, uploadedBy) {
        if (Object.keys(updates).some(key => ['songFileUrl', 'youtubeUrl', 'lyricsFileUrl', 'lyricsImages'].includes(key))) {
            const contentValidation = (0, DynamoDBModels_1.validateSongContent)(updates);
            if (!contentValidation.isValid) {
                throw new Error(`Content validation failed: ${contentValidation.errors.join(', ')}`);
            }
        }
        try {
            const currentSong = await this.getSong(songId);
            if (!currentSong) {
                throw new Error('Song not found');
            }
            const updateExpression = (0, DynamoDBTransformations_1.createSongUpdateExpression)(updates, uploadedBy);
            const result = await DynamoDBService_1.dynamoDBConnection.update({
                TableName: this.tableName,
                Key: {
                    PK: songId,
                    SK: 'SONG',
                },
                ...updateExpression,
                ReturnValues: 'ALL_NEW',
            });
            if (updates.category && updates.category !== currentSong.category) {
                await this.updateCategoryCount(currentSong.category, -1);
                await this.updateCategoryCount(updates.category, 1);
            }
            return (0, DynamoDBTransformations_1.dynamoItemToAPISong)(result.Attributes);
        }
        catch (error) {
            throw new Error(`Failed to update song: ${error.message}`);
        }
    }
    async deleteSong(songId) {
        try {
            const song = await this.getSong(songId);
            if (!song) {
                throw new Error('Song not found');
            }
            await DynamoDBService_1.dynamoDBConnection.delete({
                TableName: this.tableName,
                Key: {
                    PK: songId,
                    SK: 'SONG',
                },
                ConditionExpression: 'attribute_exists(PK)',
            });
            await this.updateCategoryCount(song.category, -1);
        }
        catch (error) {
            if (error.name === 'ConditionalCheckFailedException') {
                throw new Error('Song not found');
            }
            throw new Error(`Failed to delete song: ${error.message}`);
        }
    }
    async listSongs(options = {}) {
        const { limit = 20, exclusiveStartKey, category, status, isActive = true, uploadedBy, sortOrder = 'desc', } = options;
        try {
            let queryParams;
            let operation = 'scan';
            let cacheKey;
            if (category) {
                const categoryGSI = (0, DynamoDBTransformations_1.generateCategoryGSIKeys)(category, 0);
                queryParams = {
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
                operation = 'query';
                cacheKey = `listSongs:category:${category}:${limit}:${sortOrder}:${JSON.stringify({ status, isActive })}`;
            }
            else if (uploadedBy) {
                queryParams = {
                    TableName: this.tableName,
                    IndexName: 'GSI2-UserIndex',
                    KeyConditionExpression: 'GSI2PK = :userPK',
                    ExpressionAttributeValues: {
                        ':userPK': `USER#${uploadedBy}`,
                    },
                    ScanIndexForward: sortOrder === 'asc',
                    Limit: limit,
                    ExclusiveStartKey: exclusiveStartKey,
                    ...(0, DynamoDBTransformations_1.buildSongFilterExpression)({ status, isActive, category }),
                };
                operation = 'query';
                cacheKey = `listSongs:user:${uploadedBy}:${limit}:${sortOrder}:${JSON.stringify({ status, isActive, category })}`;
            }
            else {
                queryParams = {
                    TableName: this.tableName,
                    Limit: limit,
                    ExclusiveStartKey: exclusiveStartKey,
                    ...(0, DynamoDBTransformations_1.buildSongFilterExpression)({ status, isActive, category }),
                };
                operation = 'scan';
                cacheKey = `listSongs:all:${limit}:${JSON.stringify({ status, isActive, category })}`;
            }
            const { result } = await DynamoDBPerformanceOptimizer_1.dynamoDBPerformanceOptimizer.executeOptimizedQuery(operation, queryParams, exclusiveStartKey ? undefined : cacheKey, {
                expectedResultSize: limit > 50 ? 'large' : 'small',
                frequentlyAccessed: !exclusiveStartKey,
                category,
                userId: uploadedBy
            });
            const songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
            return {
                items: songs,
                lastEvaluatedKey: result.LastEvaluatedKey,
                hasMore: !!result.LastEvaluatedKey,
                totalCount: result.Count,
            };
        }
        catch (error) {
            throw new Error(`Failed to list songs: ${error.message}`);
        }
    }
    async searchSongs(query) {
        const { searchTerm, limit = 20, exclusiveStartKey, category, sortOrder = 'desc', } = query;
        if (!searchTerm || searchTerm.trim().length === 0) {
            throw new Error('Search term is required');
        }
        try {
            const filterExpression = (0, DynamoDBTransformations_1.buildSearchFilterExpression)(searchTerm.toLowerCase(), {
                category,
                isActive: true,
            });
            const scanParams = {
                TableName: this.tableName,
                Limit: limit,
                ExclusiveStartKey: exclusiveStartKey,
                ...filterExpression,
            };
            const cacheKey = exclusiveStartKey ? undefined : `searchSongs:${searchTerm}:${category || 'all'}:${limit}:${sortOrder}`;
            const { result } = await DynamoDBPerformanceOptimizer_1.dynamoDBPerformanceOptimizer.executeOptimizedQuery('scan', scanParams, cacheKey, {
                expectedResultSize: 'small',
                frequentlyAccessed: !exclusiveStartKey,
                category
            });
            let songs = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
            songs = songs.sort((a, b) => {
                const scoreA = this.calculateRelevanceScore(a, searchTerm);
                const scoreB = this.calculateRelevanceScore(b, searchTerm);
                if (scoreA !== scoreB) {
                    return scoreB - scoreA;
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
            throw new Error(`Failed to search songs: ${error.message}`);
        }
    }
    async getSongsByCategory(category, options = {}) {
        return this.listSongs({ ...options, category });
    }
    async getSongsByUser(userId, options = {}) {
        return this.listSongs({ ...options, uploadedBy: userId });
    }
    async getSongs(options = {}) {
        const { search, ...listOptions } = options;
        let result;
        if (search) {
            result = await this.searchSongs({
                searchTerm: search,
                limit: listOptions.limit,
                category: listOptions.category,
                status: listOptions.status
            });
        }
        else {
            result = await this.listSongs(listOptions);
        }
        const categories = await this.getCategoryStats();
        return {
            songs: result.items,
            total: result.totalCount || 0,
            hasMore: result.hasMore,
            categories
        };
    }
    async getCategoryStats() {
        try {
            const result = await DynamoDBService_1.dynamoDBConnection.query({
                TableName: this.tableName,
                KeyConditionExpression: 'PK = :categoryPK',
                ExpressionAttributeValues: {
                    ':categoryPK': 'CATEGORY',
                },
            });
            return result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToCategoryStats)(item)) || [];
        }
        catch (error) {
            throw new Error(`Failed to get category stats: ${error.message}`);
        }
    }
    async updateCategoryCount(category, delta) {
        try {
            const updateExpression = (0, DynamoDBTransformations_1.createCategoryUpdateExpression)(delta);
            await DynamoDBService_1.dynamoDBConnection.update({
                TableName: this.tableName,
                Key: {
                    PK: 'CATEGORY',
                    SK: category,
                },
                ...updateExpression,
                ConditionExpression: 'attribute_exists(PK) OR attribute_not_exists(PK)',
            });
        }
        catch (error) {
            if (error.name === 'ConditionalCheckFailedException') {
                const categoryItem = (0, DynamoDBTransformations_1.createCategoryItem)(category, Math.max(0, delta));
                await DynamoDBService_1.dynamoDBConnection.put({
                    TableName: this.tableName,
                    Item: categoryItem,
                });
            }
            else {
                console.error(`Failed to update category count for ${category}:`, error);
            }
        }
    }
    calculateRelevanceScore(song, searchTerm) {
        const term = searchTerm.toLowerCase();
        let score = 0;
        if (song.title.toLowerCase().includes(term)) {
            score += 10;
            if (song.title.toLowerCase().startsWith(term)) {
                score += 5;
            }
        }
        if (song.titleKannada && song.titleKannada.toLowerCase().includes(term)) {
            score += 8;
        }
        if (song.description && song.description.toLowerCase().includes(term)) {
            score += 3;
        }
        const matchingTags = song.tags.filter(tag => tag.toLowerCase().includes(term));
        score += matchingTags.length * 2;
        return score;
    }
    async batchGetSongs(songIds) {
        if (songIds.length === 0) {
            return [];
        }
        try {
            const batches = [];
            for (let i = 0; i < songIds.length; i += 100) {
                batches.push(songIds.slice(i, i + 100));
            }
            const allSongs = [];
            for (const batch of batches) {
                const keys = batch.map(id => ({ PK: id, SK: 'SONG' }));
                const result = await DynamoDBService_1.dynamoDBConnection.batchGet({
                    RequestItems: {
                        [this.tableName]: {
                            Keys: keys,
                        },
                    },
                });
                const songs = result.Responses?.[this.tableName]?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPISong)(item)) || [];
                allSongs.push(...songs);
            }
            return allSongs;
        }
        catch (error) {
            throw new Error(`Failed to batch get songs: ${error.message}`);
        }
    }
    async findSongByTitle(title) {
        try {
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: this.tableName,
                FilterExpression: 'contains(#title, :title) AND #isActive = :isActive',
                ExpressionAttributeNames: {
                    '#title': 'title',
                    '#isActive': 'isActive',
                },
                ExpressionAttributeValues: {
                    ':title': title.toLowerCase(),
                    ':isActive': true,
                },
                Limit: 1,
            });
            if (!result.Items || result.Items.length === 0) {
                return null;
            }
            return (0, DynamoDBTransformations_1.dynamoItemToAPISong)(result.Items[0]);
        }
        catch (error) {
            throw new Error(`Failed to find song by title: ${error.message}`);
        }
    }
    async findOrCreateSongForLyrics(title, category, description) {
        try {
            const existingSong = await this.findSongByTitle(title);
            if (existingSong) {
                return existingSong;
            }
            const songData = {
                title,
                category: category,
                description: description || 'Lyrics available as image',
                tags: [],
                status: 'draft',
            };
            return await this.createSong(songData);
        }
        catch (error) {
            throw new Error(`Failed to find or create song for lyrics: ${error.message}`);
        }
    }
    async toggleSongActive(songId) {
        try {
            const song = await this.getSong(songId);
            if (!song) {
                throw new Error('Song not found');
            }
            return await this.updateSong(songId, { isActive: !song.isActive });
        }
        catch (error) {
            throw new Error(`Failed to toggle song active status: ${error.message}`);
        }
    }
    async addTagsToSong(songId, newTags) {
        try {
            const song = await this.getSong(songId);
            if (!song) {
                throw new Error('Song not found');
            }
            const uniqueTags = Array.from(new Set([...song.tags, ...newTags]));
            const validTags = uniqueTags.filter(tag => tag.trim().length > 0 && tag.length <= 50);
            return await this.updateSong(songId, { tags: validTags });
        }
        catch (error) {
            throw new Error(`Failed to add tags to song: ${error.message}`);
        }
    }
    async removeTagsFromSong(songId, tagsToRemove) {
        try {
            const song = await this.getSong(songId);
            if (!song) {
                throw new Error('Song not found');
            }
            const updatedTags = song.tags.filter(tag => !tagsToRemove.includes(tag));
            return await this.updateSong(songId, { tags: updatedTags });
        }
        catch (error) {
            throw new Error(`Failed to remove tags from song: ${error.message}`);
        }
    }
    async getTotalSongsCount() {
        try {
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: DynamoDBModels_1.TABLE_NAMES.SONGS,
                FilterExpression: 'SK = :sk',
                ExpressionAttributeValues: {
                    ':sk': 'SONG'
                },
                Select: 'COUNT'
            });
            return result.Count || 0;
        }
        catch (error) {
            console.error('Error getting total songs count:', error);
            return 0;
        }
    }
    async getActiveSongsCount() {
        try {
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: DynamoDBModels_1.TABLE_NAMES.SONGS,
                FilterExpression: 'SK = :sk AND #status = :status',
                ExpressionAttributeNames: {
                    '#status': 'status'
                },
                ExpressionAttributeValues: {
                    ':sk': 'SONG',
                    ':status': 'active'
                },
                Select: 'COUNT'
            });
            return result.Count || 0;
        }
        catch (error) {
            console.error('Error getting active songs count:', error);
            return 0;
        }
    }
    async updateSongMetadata(songId, type, metadata) {
        try {
            const updates = {};
            switch (type) {
                case 'song':
                    updates.songFileMetadata = metadata;
                    break;
                case 'lyrics':
                    updates.lyricsFileMetadata = metadata;
                    break;
                case 'thumbnail':
                    updates.thumbnailFileMetadata = metadata;
                    break;
            }
            return await this.updateSong(songId, updates);
        }
        catch (error) {
            throw new Error(`Failed to update song metadata: ${error.message}`);
        }
    }
    async refreshCategoryStats() {
        try {
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: this.tableName,
                FilterExpression: 'SK = :sk AND #isActive = :isActive',
                ExpressionAttributeNames: {
                    '#isActive': 'isActive',
                },
                ExpressionAttributeValues: {
                    ':sk': 'SONG',
                    ':isActive': true,
                },
                ProjectionExpression: 'category',
            });
            const categoryCounts = {};
            result.Items?.forEach((item) => {
                const category = item.category;
                categoryCounts[category] = (categoryCounts[category] || 0) + 1;
            });
            const categoryStats = [];
            for (const [category, count] of Object.entries(categoryCounts)) {
                const categoryItem = (0, DynamoDBTransformations_1.createCategoryItem)(category, count);
                await DynamoDBService_1.dynamoDBConnection.put({
                    TableName: this.tableName,
                    Item: categoryItem,
                });
                categoryStats.push({
                    category,
                    songCount: count,
                    lastUpdated: new Date(),
                    isActive: true,
                });
            }
            const allCategories = [
                'Bhava Geete',
                'Janapada Geete',
                'Devara Naama',
                'Tatva Geete',
                'Desha Bhakti Geete',
                'Others'
            ];
            for (const category of allCategories) {
                if (!categoryCounts[category]) {
                    const categoryItem = (0, DynamoDBTransformations_1.createCategoryItem)(category, 0);
                    await DynamoDBService_1.dynamoDBConnection.put({
                        TableName: this.tableName,
                        Item: categoryItem,
                    });
                    categoryStats.push({
                        category,
                        songCount: 0,
                        lastUpdated: new Date(),
                        isActive: true,
                    });
                }
            }
            return categoryStats;
        }
        catch (error) {
            throw new Error(`Failed to refresh category stats: ${error.message}`);
        }
    }
}
exports.DynamoDBSongService = DynamoDBSongService;
exports.dynamoDBSongService = new DynamoDBSongService();
exports.default = exports.dynamoDBSongService;
//# sourceMappingURL=DynamoDBSongService.js.map