"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateYouTubeUrl = exports.getAvailableCategories = exports.createEnhancedSong = exports.toggleSongStatus = exports.getAllSongsAdmin = exports.deleteSong = exports.updateSong = exports.createSong = exports.searchSongs = exports.getSongsByCategory = exports.getSongById = exports.getSongs = void 0;
const errorHandler_1 = require("../middleware/errorHandler");
const Song_1 = require("../models/Song");
const FileUploadService_1 = require("../services/FileUploadService");
const YouTubeService_1 = require("../services/YouTubeService");
exports.getSongs = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { category, search, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc', } = req.query;
    const query = { isActive: true };
    if (category) {
        const categoryMapping = {
            Classical: ['Bhava Geete', 'Tatva Geete', 'Others'],
            Folk: ['Janapada Geete', 'Desha Bhakti Geete'],
            Devotional: ['Devara Naama'],
        };
        if (categoryMapping[category]) {
            query.category = {
                $in: categoryMapping[category],
            };
        }
        else {
            query.category = category;
        }
    }
    if (search) {
        const searchStr = search.toString();
        query.$or = [
            { title: { $regex: searchStr, $options: 'i' } },
            { description: { $regex: searchStr, $options: 'i' } },
            { tags: { $in: [new RegExp(searchStr, 'i')] } },
        ];
    }
    const pageNum = Math.max(1, parseInt(page.toString()));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())));
    const skip = (pageNum - 1) * limitNum;
    const sortField = sortBy?.toString() || 'createdAt';
    const sortDirection = sortOrder?.toString() === 'asc' ? 1 : -1;
    const sortObj = {};
    sortObj[sortField] = sortDirection;
    const [rawSongs, total] = await Promise.all([
        Song_1.Song.find(query)
            .select('title titleKannada category description tags songFileUrl youtubeUrl lyricsFileUrl thumbnailUrl lastUpdatedDate createdAt isActive songFileMetadata youtubeMetadata')
            .sort(sortObj)
            .skip(skip)
            .limit(limitNum)
            .lean(),
        Song_1.Song.countDocuments(query),
    ]);
    const songs = rawSongs.map((song) => {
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
                kannada: undefined
            },
            isActive: song.isActive,
            createdAt: song.createdAt,
            updatedAt: song.lastUpdatedDate || song.createdAt
        };
    });
    const totalPages = Math.ceil(total / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;
    const response = {
        success: true,
        data: {
            songs,
            pagination: {
                currentPage: pageNum,
                totalPages,
                totalItems: total,
                itemsPerPage: limitNum,
                hasNextPage,
                hasPrevPage,
            },
        },
    };
    res.status(200).json(response);
});
exports.getSongById = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { id } = req.params;
    const rawSong = await Song_1.Song.findOne({ _id: id, isActive: true }).lean();
    if (!rawSong) {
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
            kannada: undefined
        },
        isActive: rawSong.isActive,
        createdAt: rawSong.createdAt,
        updatedAt: rawSong.lastUpdatedDate || rawSong.createdAt
    };
    const response = {
        success: true,
        data: { song },
    };
    res.status(200).json(response);
});
exports.getSongsByCategory = (0, errorHandler_1.asyncHandler)(async (req, res) => {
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
    const skip = (pageNum - 1) * limitNum;
    let categoryQuery;
    if (categoryMapping[category]) {
        categoryQuery = {
            category: {
                $in: categoryMapping[category],
            },
            isActive: true,
        };
    }
    else {
        categoryQuery = { category, isActive: true };
    }
    const [songs, total] = await Promise.all([
        Song_1.Song.find(categoryQuery)
            .select('title titleKannada category description tags songFileUrl youtubeUrl lyricsFileUrl thumbnailUrl lastUpdatedDate createdAt')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(),
        Song_1.Song.countDocuments(categoryQuery),
    ]);
    const totalPages = Math.ceil(total / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;
    const response = {
        success: true,
        data: {
            songs,
            category,
            pagination: {
                currentPage: pageNum,
                totalPages,
                totalItems: total,
                itemsPerPage: limitNum,
                hasNextPage,
                hasPrevPage,
            },
        },
    };
    res.status(200).json(response);
});
exports.searchSongs = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { q: searchTerm, page = 1, limit = 20 } = req.query;
    if (!searchTerm || typeof searchTerm !== 'string') {
        throw new errorHandler_1.AppError('Search term is required', 400, 'SEARCH_TERM_REQUIRED');
    }
    const pageNum = Math.max(1, parseInt(page.toString()));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())));
    const skip = (pageNum - 1) * limitNum;
    const searchQuery = {
        isActive: true,
        $or: [
            { title: { $regex: searchTerm, $options: 'i' } },
            { description: { $regex: searchTerm, $options: 'i' } },
            { tags: { $in: [new RegExp(searchTerm, 'i')] } },
        ],
    };
    const [rawSongs, total] = await Promise.all([
        Song_1.Song.find(searchQuery)
            .select('title titleKannada category description tags songFileUrl youtubeUrl lyricsFileUrl thumbnailUrl lastUpdatedDate createdAt isActive songFileMetadata youtubeMetadata')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(),
        Song_1.Song.countDocuments(searchQuery),
    ]);
    const categoryMapping = {
        'Bhava Geete': 'Classical',
        'Tatva Geete': 'Classical',
        'Others': 'Classical',
        'Janapada Geete': 'Folk',
        'Desha Bhakti Geete': 'Folk',
        'Devara Naama': 'Devotional'
    };
    const songs = rawSongs.map((song) => {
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
                kannada: undefined
            },
            isActive: song.isActive,
            createdAt: song.createdAt,
            updatedAt: song.lastUpdatedDate || song.createdAt
        };
    });
    const totalPages = Math.ceil(total / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;
    const response = {
        success: true,
        data: {
            songs,
            searchTerm,
            pagination: {
                currentPage: pageNum,
                totalPages,
                totalItems: total,
                itemsPerPage: limitNum,
                hasNextPage,
                hasPrevPage,
            },
        },
    };
    res.status(200).json(response);
});
exports.createSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { title, category, description, tags, songFileUrl, youtubeUrl, lyricsFileUrl, thumbnailUrl, lyrics, audioUrl, } = req.body;
    const songData = {
        title,
        category,
        description: description || lyrics,
        tags: tags || [],
        songFileUrl: songFileUrl || audioUrl,
        lastUpdatedDate: new Date(),
        isActive: true,
    };
    if (youtubeUrl)
        songData.youtubeUrl = youtubeUrl;
    if (lyricsFileUrl)
        songData.lyricsFileUrl = lyricsFileUrl;
    if (thumbnailUrl)
        songData.thumbnailUrl = thumbnailUrl;
    const song = await Song_1.Song.create(songData);
    const response = {
        success: true,
        data: { song },
        message: 'Song created successfully',
    };
    res.status(201).json(response);
});
exports.updateSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { id } = req.params;
    const { title, category, description, tags, songFileUrl, youtubeUrl, lyricsFileUrl, thumbnailUrl, lyrics, audioUrl, } = req.body;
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
    updateData.lastUpdatedDate = new Date();
    const song = await Song_1.Song.findByIdAndUpdate(id, updateData, {
        new: true,
        runValidators: true,
    });
    if (!song) {
        throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
    }
    const response = {
        success: true,
        data: { song },
        message: 'Song updated successfully',
    };
    res.status(200).json(response);
});
exports.deleteSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { id } = req.params;
    const song = await Song_1.Song.findByIdAndUpdate(id, { isActive: false }, { new: true });
    if (!song) {
        throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
    }
    const response = {
        success: true,
        data: { song },
        message: 'Song deactivated successfully',
    };
    res.status(200).json(response);
});
exports.getAllSongsAdmin = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { category, search, page = 1, limit = 20, includeInactive = false, } = req.query;
    const query = {};
    if (!includeInactive) {
        query.isActive = true;
    }
    if (category) {
        query.category = category;
    }
    if (search) {
        const searchStr = search.toString();
        query.$or = [
            { title: { $regex: searchStr, $options: 'i' } },
            { description: { $regex: searchStr, $options: 'i' } },
            { tags: { $in: [new RegExp(searchStr, 'i')] } },
        ];
    }
    const pageNum = Math.max(1, parseInt(page.toString()));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit.toString())));
    const skip = (pageNum - 1) * limitNum;
    const [songs, total] = await Promise.all([
        Song_1.Song.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(),
        Song_1.Song.countDocuments(query),
    ]);
    const totalPages = Math.ceil(total / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;
    const response = {
        success: true,
        data: {
            songs,
            pagination: {
                currentPage: pageNum,
                totalPages,
                totalItems: total,
                itemsPerPage: limitNum,
                hasNextPage,
                hasPrevPage,
            },
        },
    };
    res.status(200).json(response);
});
exports.toggleSongStatus = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { id } = req.params;
    const song = await Song_1.Song.findById(id);
    if (!song) {
        throw new errorHandler_1.AppError('Song not found', 404, 'SONG_NOT_FOUND');
    }
    song.isActive = !song.isActive;
    await song.save();
    const response = {
        success: true,
        data: { song },
        message: `Song ${song.isActive ? 'activated' : 'deactivated'} successfully`,
    };
    res.status(200).json(response);
});
exports.createEnhancedSong = (0, errorHandler_1.asyncHandler)(async (req, res) => {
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
    const songData = {
        title,
        titleKannada: titleKannada || undefined,
        category,
        description: description || undefined,
        tags: processedTags,
        youtubeUrl: hasYouTubeUrl ? youtubeUrl : undefined,
        youtubeMetadata: youtubeMetadata || undefined,
        lastUpdatedDate: new Date(),
        isActive: true,
    };
    const song = await Song_1.Song.create(songData);
    const songId = song._id.toString();
    const uploadResults = {};
    const uploadErrors = [];
    try {
        if (files?.songFile && files.songFile[0]) {
            const songFileResult = await FileUploadService_1.fileUploadService.uploadSongFile(files.songFile[0], songId);
            if (songFileResult.success) {
                song.songFileUrl = songFileResult.url;
                song.songFileMetadata = songFileResult.metadata;
                uploadResults.songFile = songFileResult;
            }
            else {
                uploadErrors.push(`Song file upload failed: ${songFileResult.error}`);
            }
        }
        if (files?.lyricsFile && files.lyricsFile[0]) {
            const lyricsFileResult = await FileUploadService_1.fileUploadService.uploadLyricsFile(files.lyricsFile[0], songId);
            if (lyricsFileResult.success) {
                song.lyricsFileUrl = lyricsFileResult.url;
                song.lyricsFileMetadata = lyricsFileResult.metadata;
                uploadResults.lyricsFile = lyricsFileResult;
            }
            else {
                uploadErrors.push(`Lyrics file upload failed: ${lyricsFileResult.error}`);
            }
        }
        if (files?.thumbnailFile && files.thumbnailFile[0]) {
            const thumbnailFileResult = await FileUploadService_1.fileUploadService.uploadThumbnailFile(files.thumbnailFile[0], songId);
            if (thumbnailFileResult.success) {
                song.thumbnailUrl = thumbnailFileResult.url;
                song.thumbnailFileMetadata = thumbnailFileResult.metadata;
                uploadResults.thumbnailFile = thumbnailFileResult;
            }
            else {
                uploadErrors.push(`Thumbnail file upload failed: ${thumbnailFileResult.error}`);
            }
        }
        await song.save();
        const finalHasContent = !!(song.songFileUrl ||
            song.youtubeUrl ||
            song.lyricsFileUrl);
        if (!finalHasContent) {
            await Song_1.Song.findByIdAndDelete(songId);
            throw new errorHandler_1.AppError(`Song creation failed: ${uploadErrors.join(', ')}`, 400, 'UPLOAD_FAILED');
        }
        const response = {
            success: true,
            data: {
                song,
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
        await Song_1.Song.findByIdAndDelete(songId);
        if (uploadError instanceof errorHandler_1.AppError) {
            throw uploadError;
        }
        throw new errorHandler_1.AppError('Song creation failed during file upload', 500, 'UPLOAD_ERROR');
    }
});
exports.getAvailableCategories = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    try {
        const categories = await Song_1.Song.distinct('category', { isActive: true });
        const categoryMapping = {
            'Bhava Geete': 'Classical',
            'Janapada Geete': 'Folk',
            'Devara Naama': 'Devotional',
            'Tatva Geete': 'Classical',
            'Desha Bhakti Geete': 'Folk',
            Others: 'Classical',
        };
        const categoryInfo = await Promise.all(categories.map(async (category) => {
            const count = await Song_1.Song.countDocuments({ category, isActive: true });
            const legacyCategory = categoryMapping[category] ||
                'Classical';
            return {
                value: category,
                label: category,
                legacyValue: legacyCategory,
                count,
            };
        }));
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
        legacyCategories.sort((a, b) => {
            if (b.count !== a.count)
                return b.count - a.count;
            return a.label.localeCompare(b.label);
        });
        const response = {
            success: true,
            data: {
                categories: legacyCategories,
                enhancedCategories: categoryInfo,
                mapping: categoryMapping,
            },
        };
        res.status(200).json(response);
    }
    catch (error) {
        console.error('Error fetching categories:', error);
        throw new errorHandler_1.AppError('Failed to fetch categories', 500, 'CATEGORIES_FETCH_ERROR');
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
//# sourceMappingURL=songController.js.map