"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeFromFavorites = exports.addToFavorites = exports.getUserFavorites = exports.updateUserProfile = exports.getUserProfile = void 0;
const DynamoDBService_1 = require("../services/DynamoDBService");
const DynamoDBSongService_1 = require("../services/DynamoDBSongService");
const DynamoDBUserService_1 = require("../services/DynamoDBUserService");
const getUserProfile = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: {
                    message: 'User not authenticated',
                    code: 'UNAUTHORIZED',
                },
            });
        }
        const user = await DynamoDBUserService_1.dynamoDBUserService.getUser(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        let favoriteSongs = [];
        if (user.favorites.length > 0) {
            favoriteSongs = await DynamoDBSongService_1.dynamoDBSongService.batchGetSongs(user.favorites);
        }
        return res.json({
            success: true,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                favorites: favoriteSongs.map((song) => ({
                    _id: song._id,
                    title: song.title,
                    category: song.category,
                })),
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        });
    }
    catch (error) {
        console.error('Error fetching user profile:', error);
        return res.status(500).json({
            success: false,
            error: {
                message: 'Failed to fetch user profile',
                code: 'INTERNAL_ERROR',
            },
        });
    }
};
exports.getUserProfile = getUserProfile;
const updateUserProfile = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const userId = req.user?.id;
        const { name } = req.body;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: {
                    message: 'User not authenticated',
                    code: 'UNAUTHORIZED',
                },
            });
        }
        if (!name || typeof name !== 'string' || name.trim().length < 2) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Name must be at least 2 characters long',
                    code: 'VALIDATION_ERROR',
                },
            });
        }
        if (name.trim().length > 100) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Name cannot exceed 100 characters',
                    code: 'VALIDATION_ERROR',
                },
            });
        }
        const user = await DynamoDBUserService_1.dynamoDBUserService.updateUser(userId, { name: name.trim() });
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        let favoriteSongs = [];
        if (user.favorites.length > 0) {
            favoriteSongs = await DynamoDBSongService_1.dynamoDBSongService.batchGetSongs(user.favorites);
        }
        return res.json({
            success: true,
            message: 'Profile updated successfully',
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                favorites: favoriteSongs.map((song) => ({
                    _id: song._id,
                    title: song.title,
                    category: song.category,
                })),
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        });
    }
    catch (error) {
        console.error('Error updating user profile:', error);
        return res.status(500).json({
            success: false,
            error: {
                message: 'Failed to update user profile',
                code: 'INTERNAL_ERROR',
            },
        });
    }
};
exports.updateUserProfile = updateUserProfile;
const getUserFavorites = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const userId = req.user?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: {
                    message: 'User not authenticated',
                    code: 'UNAUTHORIZED',
                },
            });
        }
        const user = await DynamoDBUserService_1.dynamoDBUserService.getUser(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        let favorites = [];
        if (user.favorites.length > 0) {
            const favoriteSongs = await DynamoDBSongService_1.dynamoDBSongService.batchGetSongs(user.favorites);
            favorites = favoriteSongs.filter((song) => song.isActive);
        }
        return res.json({
            success: true,
            data: {
                favorites,
                total: favorites.length,
            },
        });
    }
    catch (error) {
        console.error('Error fetching user favorites:', error);
        return res.status(500).json({
            success: false,
            error: {
                message: 'Failed to fetch favorites',
                code: 'INTERNAL_ERROR',
            },
        });
    }
};
exports.getUserFavorites = getUserFavorites;
const addToFavorites = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const userId = req.user?.id;
        const { songId } = req.params;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: {
                    message: 'User not authenticated',
                    code: 'UNAUTHORIZED',
                },
            });
        }
        if (!songId || songId.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Invalid song ID format',
                    code: 'VALIDATION_ERROR',
                },
            });
        }
        const song = await DynamoDBSongService_1.dynamoDBSongService.getSong(songId);
        if (!song || !song.isActive) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'Song not found or inactive',
                    code: 'SONG_NOT_FOUND',
                },
            });
        }
        const updatedUser = await DynamoDBUserService_1.dynamoDBUserService.addToFavorites(userId, songId);
        return res.json({
            success: true,
            message: 'Song added to favorites',
            favorites: updatedUser.favorites,
        });
    }
    catch (error) {
        console.error('Error adding to favorites:', error);
        if (error.message.includes('User not found')) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        return res.status(500).json({
            success: false,
            error: {
                message: 'Failed to add song to favorites',
                code: 'INTERNAL_ERROR',
            },
        });
    }
};
exports.addToFavorites = addToFavorites;
const removeFromFavorites = async (req, res) => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        const userId = req.user?.id;
        const { songId } = req.params;
        if (!userId) {
            return res.status(401).json({
                success: false,
                error: {
                    message: 'User not authenticated',
                    code: 'UNAUTHORIZED',
                },
            });
        }
        if (!songId || songId.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Invalid song ID format',
                    code: 'VALIDATION_ERROR',
                },
            });
        }
        const updatedUser = await DynamoDBUserService_1.dynamoDBUserService.removeFromFavorites(userId, songId);
        return res.json({
            success: true,
            message: 'Song removed from favorites',
            favorites: updatedUser.favorites,
        });
    }
    catch (error) {
        console.error('Error removing from favorites:', error);
        if (error.message.includes('User not found')) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        return res.status(500).json({
            success: false,
            error: {
                message: 'Failed to remove song from favorites',
                code: 'INTERNAL_ERROR',
            },
        });
    }
};
exports.removeFromFavorites = removeFromFavorites;
//# sourceMappingURL=userController.js.map