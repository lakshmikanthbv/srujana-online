"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeLyricsFromSong = exports.getSongLyrics = exports.getMySongs = exports.uploadLyricsToSong = void 0;
const DynamoDBService_1 = require("../services/DynamoDBService");
const DynamoDBSongService_1 = require("../services/DynamoDBSongService");
const FileUploadService_1 = require("../services/FileUploadService");
const uploadLyricsToSong = async (req, res) => {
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
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'No file uploaded. Please select a lyrics image file.',
                    code: 'NO_FILE',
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
                    code: 'SONG_NOT_FOUND',
                },
            });
            return;
        }
        const lyricsFileResult = await FileUploadService_1.fileUploadService.uploadLyricsFile(req.file, songId);
        if (!lyricsFileResult.success) {
            res.status(400).json({
                success: false,
                error: {
                    message: lyricsFileResult.error || 'Failed to upload lyrics file.',
                    code: 'UPLOAD_FAILED',
                },
            });
            return;
        }
        const updatedSong = await DynamoDBSongService_1.dynamoDBSongService.updateSong(songId, {
            lyricsFileUrl: lyricsFileResult.url,
            lyricsFileMetadata: lyricsFileResult.metadata,
        });
        const response = {
            success: true,
            data: {
                song: updatedSong,
                uploadResult: lyricsFileResult,
            },
            message: 'Lyrics uploaded successfully.',
        };
        res.status(201).json(response);
    }
    catch (error) {
        console.error('Upload lyrics error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to upload lyrics. Please try again.',
                code: 'UPLOAD_FAILED',
            },
        });
    }
};
exports.uploadLyricsToSong = uploadLyricsToSong;
const getMySongs = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const userId = req.user.id;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const result = await DynamoDBSongService_1.dynamoDBSongService.getSongsByUser(userId, {
            limit,
        });
        const response = {
            success: true,
            data: {
                songs: result.items,
                pagination: {
                    page,
                    limit,
                    total: result.totalCount || 0,
                    pages: Math.ceil((result.totalCount || 0) / limit),
                    hasMore: result.hasMore,
                },
            },
        };
        res.json(response);
    }
    catch (error) {
        console.error('Get my songs error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to retrieve songs.',
                code: 'FETCH_FAILED',
            },
        });
    }
};
exports.getMySongs = getMySongs;
const getSongLyrics = async (req, res) => {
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
        const song = await DynamoDBSongService_1.dynamoDBSongService.getSong(songId);
        if (!song) {
            res.status(404).json({
                success: false,
                error: {
                    message: 'Song not found.',
                    code: 'SONG_NOT_FOUND',
                },
            });
            return;
        }
        const response = {
            success: true,
            data: {
                song: song,
                lyricsFileUrl: song.lyricsFileUrl,
            },
        };
        res.json(response);
    }
    catch (error) {
        console.error('Get song lyrics error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to retrieve song lyrics.',
                code: 'FETCH_FAILED',
            },
        });
    }
};
exports.getSongLyrics = getSongLyrics;
const removeLyricsFromSong = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const { songId } = req.params;
        const userRole = req.user.role;
        if (userRole !== 'admin') {
            res.status(403).json({
                success: false,
                error: {
                    message: 'Only administrators can remove lyrics.',
                    code: 'INSUFFICIENT_PERMISSIONS',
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
                    code: 'SONG_NOT_FOUND',
                },
            });
            return;
        }
        if (existingSong.lyricsFileMetadata?.key) {
            try {
                await FileUploadService_1.fileUploadService.deleteFile(existingSong.lyricsFileMetadata.key);
            }
            catch (s3Error) {
                console.error('Error deleting lyrics file from S3:', s3Error);
            }
        }
        const updatedSong = await DynamoDBSongService_1.dynamoDBSongService.updateSong(songId, {
            lyricsFileUrl: undefined,
            lyricsFileMetadata: undefined,
        });
        const response = {
            success: true,
            data: {
                song: updatedSong,
            },
            message: 'Lyrics removed successfully.',
        };
        res.json(response);
    }
    catch (error) {
        console.error('Remove lyrics error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to remove lyrics.',
                code: 'REMOVE_FAILED',
            },
        });
    }
};
exports.removeLyricsFromSong = removeLyricsFromSong;
//# sourceMappingURL=lyricsController.js.map