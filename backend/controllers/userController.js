"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeFromFavorites = exports.addToFavorites = exports.getUserFavorites = exports.updateUserProfile = exports.getUserProfile = void 0;
const Song_1 = require("../models/Song");
const User_1 = require("../models/User");
const getUserProfile = async (req, res) => {
    try {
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
        const user = await User_1.User.findById(userId).populate('favorites', 'title artist category');
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        return res.json({
            success: true,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                favorites: user.favorites,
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
        const user = await User_1.User.findByIdAndUpdate(userId, { name: name.trim() }, { new: true, runValidators: true }).populate('favorites', 'title artist category');
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        return res.json({
            success: true,
            message: 'Profile updated successfully',
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                favorites: user.favorites,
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
        const user = await User_1.User.findById(userId).populate({
            path: 'favorites',
            match: { isActive: true },
            select: 'title titleKannada category description tags songFileUrl youtubeUrl lyricsFileUrl thumbnailUrl',
        });
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        return res.json({
            success: true,
            data: {
                favorites: user.favorites || [],
                total: user.favorites?.length || 0,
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
        if (!songId || !songId.match(/^[0-9a-fA-F]{24}$/)) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Invalid song ID format',
                    code: 'VALIDATION_ERROR',
                },
            });
        }
        const song = await Song_1.Song.findOne({ _id: songId, isActive: true });
        if (!song) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'Song not found or inactive',
                    code: 'SONG_NOT_FOUND',
                },
            });
        }
        const user = await User_1.User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        if (user.favorites.includes(songId)) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Song is already in favorites',
                    code: 'ALREADY_IN_FAVORITES',
                },
            });
        }
        user.favorites.push(songId);
        await user.save();
        return res.json({
            success: true,
            message: 'Song added to favorites',
            favorites: user.favorites,
        });
    }
    catch (error) {
        console.error('Error adding to favorites:', error);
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
        if (!songId || !songId.match(/^[0-9a-fA-F]{24}$/)) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Invalid song ID format',
                    code: 'VALIDATION_ERROR',
                },
            });
        }
        const user = await User_1.User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    message: 'User not found',
                    code: 'USER_NOT_FOUND',
                },
            });
        }
        if (!user.favorites.includes(songId)) {
            return res.status(400).json({
                success: false,
                error: {
                    message: 'Song is not in favorites',
                    code: 'NOT_IN_FAVORITES',
                },
            });
        }
        user.favorites = user.favorites.filter(id => id.toString() !== songId);
        await user.save();
        return res.json({
            success: true,
            message: 'Song removed from favorites',
            favorites: user.favorites,
        });
    }
    catch (error) {
        console.error('Error removing from favorites:', error);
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