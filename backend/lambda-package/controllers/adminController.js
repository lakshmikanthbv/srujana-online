"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refreshCategoryStats = exports.deleteSong = exports.updateSong = exports.getAdminSongs = exports.uploadSong = exports.getAdminStatistics = void 0;
const DynamoDBSearchService_1 = require("../services/DynamoDBSearchService");
const DynamoDBService_1 = require("../services/DynamoDBService");
const DynamoDBSongService_1 = require("../services/DynamoDBSongService");
const DynamoDBUserService_1 = require("../services/DynamoDBUserService");
const FileUploadService_1 = require("../services/FileUploadService");
const getAdminStatistics = async (_req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const totalSongs = await DynamoDBSongService_1.dynamoDBSongService.getTotalSongsCount();
        const activeSongs = await DynamoDBSongService_1.dynamoDBSongService.getActiveSongsCount();
        const categoryStats = await DynamoDBSongService_1.dynamoDBSongService.getCategoryStats();
        const userStats = await DynamoDBUserService_1.dynamoDBUserService.getUserStats();
        const formattedCategoryStats = categoryStats.map(stat => ({
            category: stat.category,
            count: stat.songCount || 0,
        }));
        const response = {
            success: true,
            data: {
                totalSongs,
                activeSongs,
                totalUsers: userStats.totalUsers,
                categoryStats: formattedCategoryStats,
                lastUpdated: new Date(),
            },
        };
        res.json(response);
    }
    catch (error) {
        console.error('Get admin statistics error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to retrieve admin statistics.',
                code: 'FETCH_FAILED',
            },
        });
    }
};
exports.getAdminStatistics = getAdminStatistics;
const uploadSong = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const { title, titleKannada, category, description, tags, youtubeUrl, } = req.body;
        const files = req.files;
        if (!title || !category) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Title and category are required.',
                    code: 'MISSING_REQUIRED_FIELDS',
                },
            });
            return;
        }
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
            res.status(400).json({
                success: false,
                error: {
                    message: 'At least one content type is required: song file, lyrics file, or YouTube URL',
                    code: 'CONTENT_REQUIRED',
                },
            });
            return;
        }
        try {
            const songData = {
                title,
                titleKannada: titleKannada || undefined,
                category,
                description: description || undefined,
                tags: processedTags,
                youtubeUrl: hasYouTubeUrl ? youtubeUrl : undefined,
                status: 'published',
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
                    res.status(400).json({
                        success: false,
                        error: {
                            message: `Song creation failed: ${uploadErrors.join(', ')}`,
                            code: 'UPLOAD_FAILED',
                        },
                    });
                    return;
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
                throw uploadError;
            }
        }
        catch (error) {
            console.error('Song upload error:', error);
            res.status(500).json({
                success: false,
                error: {
                    message: `Failed to upload song: ${error.message}`,
                    code: 'SONG_UPLOAD_ERROR',
                },
            });
        }
    }
    catch (error) {
        console.error('Upload song error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to upload song.',
                code: 'UPLOAD_FAILED',
            },
        });
    }
};
exports.uploadSong = uploadSong;
const getAdminSongs = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const category = req.query.category;
        const search = req.query.search;
        const status = req.query.status;
        const lastEvaluatedKey = req.query.lastEvaluatedKey;
        let exclusiveStartKey = undefined;
        if (lastEvaluatedKey) {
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
                    searchTerm: search.trim(),
                    category: category && category !== 'All Categories' ? category : undefined,
                    limit,
                    exclusiveStartKey,
                    sortOrder: 'desc',
                    includeInactive: true,
                });
            }
            else {
                result = await DynamoDBSongService_1.dynamoDBSongService.listSongs({
                    limit,
                    exclusiveStartKey,
                    category: category && category !== 'All Categories' ? category : undefined,
                    status: status,
                    isActive: undefined,
                    sortOrder: 'desc',
                });
            }
            const categoryStats = await DynamoDBSongService_1.dynamoDBSongService.getCategoryStats();
            let nextPageToken = undefined;
            if (result.lastEvaluatedKey) {
                nextPageToken = Buffer.from(JSON.stringify(result.lastEvaluatedKey)).toString('base64');
            }
            const response = {
                success: true,
                data: {
                    songs: result.items,
                    pagination: {
                        currentPage: page,
                        itemsPerPage: limit,
                        totalItems: result.totalCount || result.items.length,
                        hasNextPage: result.hasMore,
                        hasPrevPage: page > 1,
                        nextPageToken,
                        lastEvaluatedKey: result.lastEvaluatedKey,
                    },
                    categories: categoryStats.map(stat => ({
                        category: stat.category,
                        count: stat.songCount || 0,
                    })),
                },
            };
            res.json(response);
        }
        catch (error) {
            console.error('Get admin songs error:', error);
            res.status(500).json({
                success: false,
                error: {
                    message: `Failed to retrieve songs: ${error.message}`,
                    code: 'FETCH_FAILED',
                },
            });
        }
    }
    catch (error) {
        console.error('Get admin songs error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to retrieve songs.',
                code: 'FETCH_FAILED',
            },
        });
    }
};
exports.getAdminSongs = getAdminSongs;
const updateSong = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const { songId } = req.params;
        const updateData = req.body;
        if (!songId) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Song ID is required.',
                    code: 'MISSING_SONG_ID',
                },
            });
            return;
        }
        const existingSong = await DynamoDBSongService_1.dynamoDBSongService.getSong(songId);
        if (!existingSong) {
            res.status(404).json({
                success: false,
                error: {
                    message: 'Song not found.',
                    code: 'NOT_FOUND',
                },
            });
            return;
        }
        const updatedSong = await DynamoDBSongService_1.dynamoDBSongService.updateSong(songId, updateData);
        const response = {
            success: true,
            data: {
                song: updatedSong,
            },
            message: 'Song updated successfully.',
        };
        res.json(response);
    }
    catch (error) {
        console.error('Update song error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to update song.',
                code: 'UPDATE_FAILED',
            },
        });
    }
};
exports.updateSong = updateSong;
const deleteSong = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const { songId } = req.params;
        if (!songId) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Song ID is required.',
                    code: 'MISSING_SONG_ID',
                },
            });
            return;
        }
        const existingSong = await DynamoDBSongService_1.dynamoDBSongService.getSong(songId);
        if (!existingSong) {
            res.status(404).json({
                success: false,
                error: {
                    message: 'Song not found.',
                    code: 'NOT_FOUND',
                },
            });
            return;
        }
        const filesToDelete = [];
        if (existingSong.songFileMetadata?.key) {
            filesToDelete.push(existingSong.songFileMetadata.key);
        }
        if (existingSong.lyricsFileMetadata?.key) {
            filesToDelete.push(existingSong.lyricsFileMetadata.key);
        }
        if (existingSong.thumbnailFileMetadata?.key) {
            filesToDelete.push(existingSong.thumbnailFileMetadata.key);
        }
        for (const fileKey of filesToDelete) {
            try {
                await FileUploadService_1.fileUploadService.deleteFile(fileKey);
            }
            catch (s3Error) {
                console.error(`Error deleting file ${fileKey} from S3:`, s3Error);
            }
        }
        await DynamoDBSongService_1.dynamoDBSongService.deleteSong(songId);
        const response = {
            success: true,
            message: 'Song deleted successfully.',
        };
        res.json(response);
    }
    catch (error) {
        console.error('Delete song error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to delete song.',
                code: 'DELETE_FAILED',
            },
        });
    }
};
exports.deleteSong = deleteSong;
const refreshCategoryStats = async (_req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const categoryStats = await DynamoDBSongService_1.dynamoDBSongService.refreshCategoryStats();
        const response = {
            success: true,
            data: {
                categoryStats: categoryStats.map(stat => ({
                    category: stat.category,
                    count: stat.songCount,
                })),
                refreshedAt: new Date(),
            },
            message: 'Category statistics refreshed successfully.',
        };
        res.json(response);
    }
    catch (error) {
        console.error('Refresh category stats error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to refresh category statistics.',
                code: 'REFRESH_FAILED',
            },
        });
    }
};
exports.refreshCategoryStats = refreshCategoryStats;
//# sourceMappingURL=adminController.js.map