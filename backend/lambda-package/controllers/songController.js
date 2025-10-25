"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refreshFileUrl = exports.validateYouTubeUrl = exports.getAvailableCategories = exports.createEnhancedSong = exports.toggleSongStatus = exports.getAllSongsAdmin = exports.deleteSong = exports.updateSong = exports.createSong = exports.searchSongs = exports.getSearchAnalytics = exports.getSongsByCategory = exports.getSongById = exports.getSongs = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const DynamoDBSearchService_1 = require("../services/DynamoDBSearchService");
const DynamoDBService_1 = require("../services/DynamoDBService");
const DynamoDBSongService_1 = require("../services/DynamoDBSongService");
const FileUploadService_1 = require("../services/FileUploadService");
const YouTubeService_1 = require("../services/YouTubeService");
exports.getSongs = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { category, search, page = 1, limit = 20, sortOrder = 'desc', lastEvaluatedKey, } = req.query;
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())));
    let exclusiveStartKey = undefined;
    if (lastEvaluatedKey && typeof lastEvaluatedKey === 'string') {
        try {
            exclusiveStartKey = JSON.parse(Buffer.from(lastEvaluatedKey, 'base64').toString());
        }
        catch (error) {
            console.warn('Invalid lastEvaluatedKey provided:', error);
        }
    }
    try {
        let result;
        if (search) {
            result = await DynamoDBSearchService_1.dynamoDBSearchService.searchByText({
                searchTerm: search.toString().trim(),
                category: category,
                limit: limitNum,
                exclusiveStartKey,
                sortOrder: sortOrder?.toString() === 'asc' ? 'asc' : 'desc',
            });
        }
        else if (category) {
            result = await DynamoDBSearchService_1.dynamoDBSearchService.searchByCategory(category, {
                limit: limitNum,
                exclusiveStartKey,
                sortOrder: sortOrder?.toString() === 'asc' ? 'asc' : 'desc',
                isActive: true,
            });
        }
        else {
            result = await DynamoDBSongService_1.dynamoDBSongService.listSongs({
                limit: limitNum,
                exclusiveStartKey,
                sortOrder: sortOrder?.toString() === 'asc' ? 'asc' : 'desc',
                isActive: true,
            });
        }
        const songs = result.items.map((song) => {
            const categoryMapping = {
                'Bhava Geete': 'Classical',
                'Tatva Geete': 'Classical',
                'Others': 'Classical',
                'Janapada Geete': 'Folk',
                'Desha Bhakti Geete': 'Folk',
                'Devara Naama': 'Devotional'
            };
            const legacyCategory = categoryMapping[song.category] || 'Classical';
            return {
                _id: song._id,
                title: song.title,
                titleKannada: song.titleKannada,
                artist: 'Srujana Sangeetha Samuha',
                category: legacyCategory,
                lyrics: song.description || '',
                audioUrl: song.songFileUrl || song.youtubeUrl,
                duration: song.songFileMetadata?.duration || song.youtubeMetadata?.duration || 0,
                lyricsImages: {
                    english: song.lyricsFileUrl,
                    kannada: song.lyricsImages?.kannada
                },
                isActive: song.isActive,
                createdAt: song.createdAt,
                updatedAt: song.updatedAt
            };
        });
        let nextPageToken = undefined;
        if (result.lastEvaluatedKey) {
            nextPageToken = Buffer.from(JSON.stringify(result.lastEvaluatedKey)).toString('base64');
        }
        const pageNum = Math.max(1, parseInt(page.toString()));
        const response = {
            success: true,
            data: {
                songs,
                pagination: {
                    currentPage: pageNum,
                    totalItems: result.totalCount || songs.length,
                    itemsPerPage: limitNum,
                    hasNextPage: result.hasMore,
                    hasPrevPage: pageNum > 1,
                    nextPageToken,
                    lastEvaluatedKey: result.lastEvaluatedKey,
                },
            },
        };
        res.status(200).json(response);
    }
    catch (error) {
        throw new errorHandler_1.AppError(`Failed to fetch songs: ${error.message}`, 500, 'SONGS_FETCH_ERROR');
    }
});
exports.getSongById = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { id } = req.params;
    try {
        const rawSong = await DynamoDBSongService_1.dynamoDBSongService.getSong(id);
        if (!rawSong || !rawSong.isActive) {
            throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
        }
        const categoryMapping = {
            'Bhava Geete': 'Classical',
            'Tatva Geete': 'Classical',
            'Others': 'Classical',
            'Janapada Geete': 'Folk',
            'Desha Bhakti Geete': 'Folk',
            'Devara Naama': 'Devotional'
        };
        const legacyCategory = categoryMapping[rawSong.category] || 'Classical';
        const song = {
            _id: rawSong._id,
            title: rawSong.title,
            titleKannada: rawSong.titleKannada,
            artist: 'Srujana Sangeetha Samuha',
            category: legacyCategory,
            lyrics: rawSong.description || '',
            audioUrl: rawSong.songFileUrl || rawSong.youtubeUrl,
            duration: rawSong.songFileMetadata?.duration || rawSong.youtubeMetadata?.duration || 0,
            lyricsImages: {
                english: rawSong.lyricsFileUrl,
                kannada: rawSong.lyricsImages?.kannada
            },
            isActive: rawSong.isActive,
            createdAt: rawSong.createdAt,
            updatedAt: rawSong.updatedAt
        };
        const response = {
            success: true,
            data: { song },
        };
        res.status(200).json(response);
    }
    catch (error) {
        if (error instanceof errorHandler_1.AppError) {
            throw error;
        }
        throw new errorHandler_1.AppError(`Failed to fetch song: ${error.message}`, 500, 'SONG_FETCH_ERROR');
    }
});
exports.getSongsByCategory = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { category } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const categoryMapping = {
        Classical: ['Bhava Geete', 'Tatva Geete', 'Others'],
        Folk: ['Janapada Geete', 'Desha Bhakti Geete'],
        Devotional: ['Devara Naama'],
    };
    const validEnhancedCategories = [
        'Bhava Geete',
        'Janapada Geete',
        'Devara Naama',
        'Tatva Geete',
        'Desha Bhakti Geete',
        'Others',
    ];
    const validLegacyCategories = Object.keys(categoryMapping);
    if (!validEnhancedCategories.includes(category) &&
        !validLegacyCategories.includes(category)) {
        throw new errorHandler_1.AppError('Invalid category', 400, 'INVALID_CATEGORY');
    }
    const pageNum = Math.max(1, parseInt(page.toString()));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())));
    try {
        let result;
        if (categoryMapping[category]) {
            const enhancedCategories = categoryMapping[category];
            result = await DynamoDBSearchService_1.dynamoDBSearchService.searchByCategory(enhancedCategories[0], {
                limit: limitNum,
                sortOrder: 'desc',
                isActive: true,
            });
        }
        else {
            result = await DynamoDBSearchService_1.dynamoDBSearchService.searchByCategory(category, {
                limit: limitNum,
                sortOrder: 'desc',
                isActive: true,
            });
        }
        const songs = result.items.map((song) => {
            const categoryMapping = {
                'Bhava Geete': 'Classical',
                'Tatva Geete': 'Classical',
                'Others': 'Classical',
                'Janapada Geete': 'Folk',
                'Desha Bhakti Geete': 'Folk',
                'Devara Naama': 'Devotional'
            };
            const legacyCategory = categoryMapping[song.category] || 'Classical';
            return {
                _id: song._id,
                title: song.title,
                titleKannada: song.titleKannada,
                artist: 'Srujana Sangeetha Samuha',
                category: legacyCategory,
                lyrics: song.description || '',
                audioUrl: song.songFileUrl || song.youtubeUrl,
                duration: song.songFileMetadata?.duration || song.youtubeMetadata?.duration || 0,
                lyricsImages: {
                    english: song.lyricsFileUrl,
                    kannada: song.lyricsImages?.kannada
                },
                isActive: song.isActive,
                createdAt: song.createdAt,
                updatedAt: song.updatedAt
            };
        });
        const totalPages = result.totalCount ? Math.ceil(result.totalCount / limitNum) : 1;
        const hasNextPage = result.hasMore;
        const hasPrevPage = pageNum > 1;
        const response = {
            success: true,
            data: {
                songs,
                category,
                pagination: {
                    currentPage: pageNum,
                    totalPages,
                    totalItems: result.totalCount || songs.length,
                    itemsPerPage: limitNum,
                    hasNextPage,
                    hasPrevPage,
                },
            },
        };
        res.status(200).json(response);
    }
    catch (error) {
        throw new errorHandler_1.AppError(`Failed to fetch songs by category: ${error.message}`, 500, 'CATEGORY_SONGS_FETCH_ERROR');
    }
});
exports.getSearchAnalytics = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const analytics = DynamoDBSearchService_1.dynamoDBSearchService.getSearchAnalytics();
    const response = {
        success: true,
        data: {
            analytics,
            timestamp: new Date().toISOString(),
        },
    };
    res.status(200).json(response);
});
exports.searchSongs = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { q: searchTerm, page = 1, limit = 20, category, lastEvaluatedKey } = req.query;
    if (!searchTerm || typeof searchTerm !== 'string') {
        throw new errorHandler_1.AppError('Search term is required', 400, 'SEARCH_TERM_REQUIRED');
    }
    if (searchTerm.trim().length < 2) {
        throw new errorHandler_1.AppError('Search term must be at least 2 characters', 400, 'SEARCH_TERM_TOO_SHORT');
    }
    const pageNum = Math.max(1, parseInt(page.toString()));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())));
    try {
        let exclusiveStartKey = undefined;
        if (lastEvaluatedKey && typeof lastEvaluatedKey === 'string') {
            try {
                exclusiveStartKey = JSON.parse(lastEvaluatedKey);
            }
            catch (e) {
            }
        }
        const result = await DynamoDBSearchService_1.dynamoDBSearchService.searchByText({
            searchTerm: searchTerm.toString().trim(),
            category: category,
            limit: limitNum,
            exclusiveStartKey,
            sortOrder: 'desc',
        });
        const categoryMapping = {
            'Bhava Geete': 'Classical',
            'Tatva Geete': 'Classical',
            'Others': 'Classical',
            'Janapada Geete': 'Folk',
            'Desha Bhakti Geete': 'Folk',
            'Devara Naama': 'Devotional'
        };
        const songs = result.items.map((song) => {
            const legacyCategory = categoryMapping[song.category] || 'Classical';
            return {
                _id: song._id,
                title: song.title,
                titleKannada: song.titleKannada,
                artist: 'Srujana Sangeetha Samuha',
                category: legacyCategory,
                lyrics: song.description || '',
                audioUrl: song.songFileUrl || song.youtubeUrl,
                duration: song.songFileMetadata?.duration || song.youtubeMetadata?.duration || 0,
                lyricsImages: {
                    english: song.lyricsFileUrl,
                    kannada: song.lyricsImages?.kannada
                },
                isActive: song.isActive,
                createdAt: song.createdAt,
                updatedAt: song.updatedAt
            };
        });
        const totalPages = result.totalCount ? Math.ceil(result.totalCount / limitNum) : 1;
        const hasNextPage = result.hasMore;
        const hasPrevPage = pageNum > 1;
        const response = {
            success: true,
            data: {
                songs,
                searchTerm: searchTerm.toString().trim(),
                category: category || null,
                pagination: {
                    currentPage: pageNum,
                    totalPages,
                    totalItems: result.totalCount || songs.length,
                    itemsPerPage: limitNum,
                    hasNextPage,
                    hasPrevPage,
                    lastEvaluatedKey: result.lastEvaluatedKey ? JSON.stringify(result.lastEvaluatedKey) : null,
                },
            },
        };
        res.status(200).json(response);
    }
    catch (error) {
        throw new errorHandler_1.AppError(`Search failed: ${error.message}`, 500, 'SEARCH_ERROR');
    }
});
exports.createSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { title, category, description, tags, songFileUrl, youtubeUrl, lyricsFileUrl, thumbnailUrl, lyrics, audioUrl, } = req.body;
    try {
        const songData = {
            title,
            category: category,
            description: description || lyrics,
            tags: tags || [],
            songFileUrl: songFileUrl || audioUrl,
            youtubeUrl,
            lyricsFileUrl,
            thumbnailUrl,
            status: 'active',
        };
        const song = await DynamoDBSongService_1.dynamoDBSongService.createSong(songData, req.user?.id);
        const response = {
            success: true,
            data: { song },
            message: 'Song created successfully',
        };
        res.status(201).json(response);
    }
    catch (error) {
        throw new errorHandler_1.AppError(`Failed to create song: ${error.message}`, 500, 'SONG_CREATE_ERROR');
    }
});
exports.updateSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { id } = req.params;
    const { title, category, description, tags, songFileUrl, youtubeUrl, lyricsFileUrl, thumbnailUrl, lyrics, audioUrl, } = req.body;
    try {
        const updateData = {};
        if (title)
            updateData.title = title;
        if (category)
            updateData.category = category;
        if (description || lyrics)
            updateData.description = description || lyrics;
        if (tags)
            updateData.tags = tags;
        if (songFileUrl || audioUrl)
            updateData.songFileUrl = songFileUrl || audioUrl;
        if (youtubeUrl)
            updateData.youtubeUrl = youtubeUrl;
        if (lyricsFileUrl)
            updateData.lyricsFileUrl = lyricsFileUrl;
        if (thumbnailUrl)
            updateData.thumbnailUrl = thumbnailUrl;
        const song = await DynamoDBSongService_1.dynamoDBSongService.updateSong(id, updateData, req.user?.id);
        const response = {
            success: true,
            data: { song },
            message: 'Song updated successfully',
        };
        res.status(200).json(response);
    }
    catch (error) {
        if (error.message.includes('not found')) {
            throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
        }
        throw new errorHandler_1.AppError(`Failed to update song: ${error.message}`, 500, 'SONG_UPDATE_ERROR');
    }
});
exports.deleteSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { id } = req.params;
    try {
        const song = await DynamoDBSongService_1.dynamoDBSongService.updateSong(id, { isActive: false }, req.user?.id);
        const response = {
            success: true,
            data: { song },
            message: 'Song deactivated successfully',
        };
        res.status(200).json(response);
    }
    catch (error) {
        if (error.message.includes('not found')) {
            throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
        }
        throw new errorHandler_1.AppError(`Failed to delete song: ${error.message}`, 500, 'SONG_DELETE_ERROR');
    }
});
exports.getAllSongsAdmin = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { category, search, page = 1, limit = 20, includeInactive = false, lastEvaluatedKey, } = req.query;
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())));
    let exclusiveStartKey = undefined;
    if (lastEvaluatedKey && typeof lastEvaluatedKey === 'string') {
        try {
            exclusiveStartKey = JSON.parse(Buffer.from(lastEvaluatedKey, 'base64').toString());
        }
        catch (error) {
            console.warn('Invalid lastEvaluatedKey provided:', error);
        }
    }
    try {
        let result;
        if (search) {
            result = await DynamoDBSearchService_1.dynamoDBSearchService.adminSearchByText({
                searchTerm: search.toString().trim(),
                category: category,
                limit: limitNum,
                exclusiveStartKey,
                sortOrder: 'desc',
                includeInactive: includeInactive === 'true' || includeInactive === 'true',
            });
        }
        else {
            result = await DynamoDBSongService_1.dynamoDBSongService.listSongs({
                limit: limitNum,
                exclusiveStartKey,
                category: category && category !== 'All Categories' ? category : undefined,
                isActive: includeInactive === 'true' ? undefined : true,
                sortOrder: 'desc',
            });
        }
        let nextPageToken = undefined;
        if (result.lastEvaluatedKey) {
            nextPageToken = Buffer.from(JSON.stringify(result.lastEvaluatedKey)).toString('base64');
        }
        const pageNum = Math.max(1, parseInt(page.toString()));
        const response = {
            success: true,
            data: {
                songs: result.items,
                pagination: {
                    currentPage: pageNum,
                    totalItems: result.totalCount || result.items.length,
                    itemsPerPage: limitNum,
                    hasNextPage: result.hasMore,
                    hasPrevPage: pageNum > 1,
                    nextPageToken,
                    lastEvaluatedKey: result.lastEvaluatedKey,
                },
            },
        };
        res.status(200).json(response);
    }
    catch (error) {
        throw new errorHandler_1.AppError(`Failed to fetch admin songs: ${error.message}`, 500, 'ADMIN_SONGS_FETCH_ERROR');
    }
});
exports.toggleSongStatus = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { id } = req.params;
    try {
        const song = await DynamoDBSongService_1.dynamoDBSongService.toggleSongActive(id);
        const response = {
            success: true,
            data: { song },
            message: `Song ${song.isActive ? 'activated' : 'deactivated'} successfully`,
        };
        res.status(200).json(response);
    }
    catch (error) {
        if (error.message.includes('not found')) {
            throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
        }
        throw new errorHandler_1.AppError(`Failed to toggle song status: ${error.message}`, 500, 'SONG_TOGGLE_ERROR');
    }
});
exports.createEnhancedSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { title, titleKannada, category, description, tags, youtubeUrl } = req.body;
    const files = req.files;
    let processedTags = [];
    if (tags) {
        if (Array.isArray(tags)) {
            processedTags = tags.filter((tag) => tag.trim().length > 0);
        }
        else if (typeof tags === 'string') {
            processedTags = tags
                .split(',')
                .map((tag) => tag.trim())
                .filter(tag => tag.length > 0);
        }
    }
    const hasFiles = files && (files.songFile || files.lyricsFile);
    const hasYouTubeUrl = youtubeUrl && youtubeUrl.trim().length > 0;
    if (!hasFiles && !hasYouTubeUrl) {
        throw new errorHandler_1.AppError('At least one content type is required: song file, lyrics file, or YouTube URL', 400, 'CONTENT_REQUIRED');
    }
    let youtubeMetadata;
    if (hasYouTubeUrl) {
        const youtubeValidation = await YouTubeService_1.youTubeService.validateAndFetchMetadata(youtubeUrl);
        if (!youtubeValidation.isValid) {
            throw new errorHandler_1.AppError(youtubeValidation.error || 'Invalid YouTube URL', 400, 'INVALID_YOUTUBE_URL');
        }
        youtubeMetadata = youtubeValidation.metadata;
    }
    try {
        const songData = {
            title,
            titleKannada: titleKannada || undefined,
            category: category,
            description: description || undefined,
            tags: processedTags,
            youtubeUrl: hasYouTubeUrl ? youtubeUrl : undefined,
            youtubeMetadata: youtubeMetadata || undefined,
            status: 'active',
        };
        const song = await DynamoDBSongService_1.dynamoDBSongService.createSong(songData, req.user?.id);
        const songId = song._id;
        const uploadResults = {};
        const uploadErrors = [];
        try {
            if (files?.songFile && files.songFile[0]) {
                const songFileResult = await FileUploadService_1.fileUploadService.uploadSongFile(files.songFile[0], songId);
                if (songFileResult.success) {
                    await DynamoDBSongService_1.dynamoDBSongService.updateSong(songId, {
                        songFileUrl: songFileResult.url,
                        songFileMetadata: songFileResult.metadata,
                    });
                    uploadResults.songFile = songFileResult;
                }
                else {
                    uploadErrors.push(`Song file upload failed: ${songFileResult.error}`);
                }
            }
            if (files?.lyricsFile && files.lyricsFile[0]) {
                const lyricsFileResult = await FileUploadService_1.fileUploadService.uploadLyricsFile(files.lyricsFile[0], songId);
                if (lyricsFileResult.success) {
                    await DynamoDBSongService_1.dynamoDBSongService.updateSong(songId, {
                        lyricsFileUrl: lyricsFileResult.url,
                        lyricsFileMetadata: lyricsFileResult.metadata,
                    });
                    uploadResults.lyricsFile = lyricsFileResult;
                }
                else {
                    uploadErrors.push(`Lyrics file upload failed: ${lyricsFileResult.error}`);
                }
            }
            if (files?.thumbnailFile && files.thumbnailFile[0]) {
                const thumbnailFileResult = await FileUploadService_1.fileUploadService.uploadThumbnailFile(files.thumbnailFile[0], songId);
                if (thumbnailFileResult.success) {
                    await DynamoDBSongService_1.dynamoDBSongService.updateSong(songId, {
                        thumbnailUrl: thumbnailFileResult.url,
                        thumbnailFileMetadata: thumbnailFileResult.metadata,
                    });
                    uploadResults.thumbnailFile = thumbnailFileResult;
                }
                else {
                    uploadErrors.push(`Thumbnail file upload failed: ${thumbnailFileResult.error}`);
                }
            }
            const updatedSong = await DynamoDBSongService_1.dynamoDBSongService.getSong(songId);
            const finalHasContent = !!(updatedSong?.songFileUrl ||
                updatedSong?.youtubeUrl ||
                updatedSong?.lyricsFileUrl);
            if (!finalHasContent) {
                await DynamoDBSongService_1.dynamoDBSongService.deleteSong(songId);
                throw new errorHandler_1.AppError(`Song creation failed: ${uploadErrors.join(', ')}`, 400, 'UPLOAD_FAILED');
            }
            const response = {
                success: true,
                data: {
                    song: updatedSong,
                    uploadResults,
                    uploadErrors: uploadErrors.length > 0 ? uploadErrors : undefined,
                },
                message: uploadErrors.length > 0
                    ? 'Song created with some upload warnings'
                    : 'Song created successfully',
            };
            res.status(201).json(response);
        }
        catch (uploadError) {
            await DynamoDBSongService_1.dynamoDBSongService.deleteSong(songId);
            if (uploadError instanceof errorHandler_1.AppError) {
                throw uploadError;
            }
            throw new errorHandler_1.AppError('Song creation failed during file upload', 500, 'UPLOAD_ERROR');
        }
    }
    catch (error) {
        throw new errorHandler_1.AppError(`Failed to create enhanced song: ${error.message}`, 500, 'ENHANCED_SONG_CREATE_ERROR');
    }
});
exports.getAvailableCategories = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    try {
        const categoryStats = await DynamoDBSongService_1.dynamoDBSongService.getCategoryStats();
        const categoryMapping = {
            'Bhava Geete': 'Classical',
            'Janapada Geete': 'Folk',
            'Devara Naama': 'Devotional',
            'Tatva Geete': 'Classical',
            'Desha Bhakti Geete': 'Folk',
            Others: 'Classical',
        };
        const categoryInfo = categoryStats.map(stat => {
            const legacyCategory = categoryMapping[stat.category] ||
                'Classical';
            return {
                value: stat.category,
                label: stat.category,
                legacyValue: legacyCategory,
                count: stat.songCount || 0,
            };
        });
        const legacyCategories = categoryInfo.reduce((acc, cat) => {
            const existing = acc.find(item => item.value === cat.legacyValue);
            if (existing) {
                existing.count += cat.count;
                existing.enhancedCategories = existing.enhancedCategories || [];
                existing.enhancedCategories.push({
                    value: cat.value,
                    label: cat.label,
                    count: cat.count,
                });
            }
            else {
                acc.push({
                    value: cat.legacyValue,
                    label: cat.legacyValue,
                    count: cat.count,
                    enhancedCategories: [
                        {
                            value: cat.value,
                            label: cat.label,
                            count: cat.count,
                        },
                    ],
                });
            }
            return acc;
        }, []);
        const totalCount = categoryInfo.reduce((sum, cat) => sum + cat.count, 0);
        const allCategoriesOption = {
            value: 'All Categories',
            label: 'All Categories',
            count: totalCount,
            enhancedCategories: categoryInfo,
        };
        legacyCategories.sort((a, b) => {
            if (b.count !== a.count)
                return b.count - a.count;
            return a.label.localeCompare(b.label);
        });
        const finalCategories = [allCategoriesOption, ...legacyCategories];
        const response = {
            success: true,
            data: {
                categories: finalCategories,
                enhancedCategories: categoryInfo,
                mapping: categoryMapping,
            },
        };
        res.status(200).json(response);
    }
    catch (error) {
        console.error('Error fetching categories:', error);
        throw new errorHandler_1.AppError(`Failed to fetch categories: ${error.message}`, 500, 'CATEGORIES_FETCH_ERROR');
    }
});
exports.validateYouTubeUrl = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { url } = req.body;
    if (!url || typeof url !== 'string') {
        throw new errorHandler_1.AppError('YouTube URL is required', 400, 'URL_REQUIRED');
    }
    try {
        const validationResult = await YouTubeService_1.youTubeService.validateAndFetchMetadata(url.trim());
        const response = {
            success: validationResult.isValid,
            data: validationResult.isValid
                ? {
                    metadata: validationResult.metadata,
                    embedUrl: validationResult.metadata?.videoId
                        ? YouTubeService_1.youTubeService.generateEmbedUrl(validationResult.metadata.videoId)
                        : undefined,
                    watchUrl: validationResult.metadata?.videoId
                        ? YouTubeService_1.youTubeService.generateWatchUrl(validationResult.metadata.videoId)
                        : undefined,
                }
                : undefined,
            error: validationResult.isValid
                ? undefined
                : {
                    message: validationResult.error || 'Invalid YouTube URL',
                    code: 'INVALID_YOUTUBE_URL',
                },
        };
        res.status(validationResult.isValid ? 200 : 400).json(response);
    }
    catch (error) {
        console.error('YouTube validation error:', error);
        throw new errorHandler_1.AppError('Failed to validate YouTube URL', 500, 'YOUTUBE_VALIDATION_ERROR');
    }
});
exports.refreshFileUrl = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await (0, DynamoDBService_1.connectDynamoDB)();
    const { songId, fileType } = req.params;
    if (!['song', 'lyrics', 'thumbnail'].includes(fileType)) {
        throw new errorHandler_1.AppError('Invalid file type', 400, 'INVALID_FILE_TYPE');
    }
    try {
        const song = await DynamoDBSongService_1.dynamoDBSongService.getSong(songId);
        if (!song || !song.isActive) {
            throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
        }
        let s3Key;
        let currentUrl;
        switch (fileType) {
            case 'song':
                s3Key = song.songFileMetadata?.key;
                currentUrl = song.songFileUrl;
                break;
            case 'lyrics':
                s3Key = song.lyricsFileMetadata?.key;
                currentUrl = song.lyricsFileUrl;
                break;
            case 'thumbnail':
                s3Key = song.thumbnailFileMetadata?.key;
                currentUrl = song.thumbnailUrl;
                break;
        }
        if (!s3Key || !currentUrl) {
            throw new errorHandler_1.AppError(`No ${fileType} file found for this song`, 404, 'FILE_NOT_FOUND');
        }
        const newUrl = await FileUploadService_1.fileUploadService.generatePresignedUrl(s3Key, 3600);
        if (!newUrl) {
            throw new errorHandler_1.AppError('Failed to generate new file URL', 500, 'URL_GENERATION_FAILED');
        }
        const updateData = {};
        switch (fileType) {
            case 'song':
                updateData.songFileUrl = newUrl;
                break;
            case 'lyrics':
                updateData.lyricsFileUrl = newUrl;
                break;
            case 'thumbnail':
                updateData.thumbnailUrl = newUrl;
                break;
        }
        await DynamoDBSongService_1.dynamoDBSongService.updateSong(songId, updateData);
        const response = {
            success: true,
            data: {
                url: newUrl,
                expiresIn: 3600,
                fileType,
            },
            message: 'File URL refreshed successfully',
        };
        res.status(200).json(response);
    }
    catch (error) {
        if (error instanceof errorHandler_1.AppError) {
            throw error;
        }
        throw new errorHandler_1.AppError(`Failed to refresh file URL: ${error.message}`, 500, 'FILE_URL_REFRESH_ERROR');
    }
});
//# sourceMappingURL=songController.js.map