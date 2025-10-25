"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteLyricsUpload = exports.getSongLyrics = exports.getMyUploads = exports.uploadLyrics = void 0;
const LyricsUpload_1 = require("../models/LyricsUpload");
const Song_1 = require("../models/Song");
const s3Service_1 = require("../utils/s3Service");
let s3Service;
try {
    s3Service = (0, s3Service_1.createS3Service)();
}
catch (error) {
    console.warn('S3 service not available:', error);
}
const uploadLyrics = async (req, res) => {
    try {
        if (!s3Service) {
            res.status(503).json({
                success: false,
                error: {
                    message: 'File upload service is not available. Please check S3 configuration.',
                    code: 'SERVICE_UNAVAILABLE',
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
        const { songTitle, language, isReplacement, replacedLyricsId } = req.body;
        const userId = req.user.id;
        const userRole = req.user.role;
        if (!songTitle || !language) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Song title and language are required.',
                    code: 'MISSING_FIELDS',
                },
            });
            return;
        }
        if (!['english', 'kannada'].includes(language)) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Language must be either "english" or "kannada".',
                    code: 'INVALID_LANGUAGE',
                },
            });
            return;
        }
        const fileValidation = s3Service.validateImageFile(req.file);
        if (!fileValidation.isValid) {
            res.status(400).json({
                success: false,
                error: {
                    message: fileValidation.error,
                    code: 'INVALID_FILE',
                },
            });
            return;
        }
        const existingApproved = await LyricsUpload_1.LyricsUpload.findOne({
            songTitle: { $regex: new RegExp(`^${songTitle}$`, 'i') },
            language,
            status: 'approved',
        });
        const isReplacementBool = String(isReplacement) === 'true';
        if (isReplacementBool) {
            if (!replacedLyricsId) {
                res.status(400).json({
                    success: false,
                    error: {
                        message: 'Replaced lyrics ID is required for replacement uploads.',
                        code: 'MISSING_REPLACED_ID',
                    },
                });
                return;
            }
            const replacedLyrics = await LyricsUpload_1.LyricsUpload.findById(replacedLyricsId);
            if (!replacedLyrics || replacedLyrics.status !== 'approved') {
                res.status(400).json({
                    success: false,
                    error: {
                        message: 'Invalid replaced lyrics ID or lyrics not approved.',
                        code: 'INVALID_REPLACED_ID',
                    },
                });
                return;
            }
            if (userRole !== 'admin') {
                res.status(403).json({
                    success: false,
                    error: {
                        message: 'Only administrators can replace existing lyrics.',
                        code: 'INSUFFICIENT_PERMISSIONS',
                    },
                });
                return;
            }
        }
        else if (existingApproved && userRole !== 'admin') {
            res.status(409).json({
                success: false,
                error: {
                    message: `${language.charAt(0).toUpperCase() + language.slice(1)} lyrics already exist for "${songTitle}". Contact an administrator to replace them.`,
                    code: 'LYRICS_ALREADY_EXIST',
                },
            });
            return;
        }
        const existingPending = await LyricsUpload_1.LyricsUpload.findOne({
            songTitle: { $regex: new RegExp(`^${songTitle}$`, 'i') },
            language,
            uploadedBy: userId,
            status: 'pending',
        });
        if (existingPending) {
            res.status(409).json({
                success: false,
                error: {
                    message: `You already have a pending ${language} lyrics upload for "${songTitle}". Please wait for review.`,
                    code: 'PENDING_UPLOAD_EXISTS',
                },
            });
            return;
        }
        const s3Key = s3Service.generateLyricsKey(songTitle, language, req.file.originalname);
        const uploadResult = await s3Service.uploadFile(req.file.buffer, s3Key, req.file.mimetype);
        const requiresApproval = userRole !== 'admin';
        const status = requiresApproval ? 'pending' : 'approved';
        const lyricsUpload = new LyricsUpload_1.LyricsUpload({
            songTitle,
            language,
            uploadedBy: userId,
            fileName: req.file.originalname,
            s3Key: uploadResult.key,
            s3Url: uploadResult.url,
            fileSize: uploadResult.size,
            mimeType: req.file.mimetype,
            status,
            isReplacement: isReplacementBool,
            replacedLyricsId: replacedLyricsId || undefined,
            ...(status === 'approved' && {
                reviewedBy: userId,
                reviewedAt: new Date(),
            }),
        });
        await lyricsUpload.save();
        if (status === 'approved') {
            let song = await Song_1.Song.findOne({
                title: { $regex: new RegExp(`^${songTitle}$`, 'i') },
                isActive: true,
            });
            if (!song) {
                song = new Song_1.Song({
                    title: songTitle,
                    artist: 'Unknown Artist',
                    category: 'Classical',
                    lyrics: 'Lyrics available as image',
                    isActive: true,
                });
                await song.save();
            }
            if (!song.lyricsImages) {
                song.lyricsImages = {};
            }
            song.lyricsImages[language] = uploadResult.url;
            await song.save();
            if (isReplacementBool && replacedLyricsId) {
                await LyricsUpload_1.LyricsUpload.findByIdAndUpdate(replacedLyricsId, {
                    status: 'replaced',
                    reviewedAt: new Date(),
                });
            }
        }
        const response = {
            success: true,
            upload: lyricsUpload.toJSON(),
            message: requiresApproval
                ? `${language.charAt(0).toUpperCase() + language.slice(1)} lyrics uploaded successfully. Waiting for admin approval.`
                : `${language.charAt(0).toUpperCase() + language.slice(1)} lyrics uploaded and approved successfully.`,
            requiresApproval,
        };
        res.status(201).json(response);
    }
    catch (error) {
        console.error('Upload lyrics error:', error);
        if (req.body.s3Key && s3Service) {
            try {
                await s3Service.deleteFile(req.body.s3Key);
            }
            catch (cleanupError) {
                console.error('Error cleaning up uploaded file:', cleanupError);
            }
        }
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to upload lyrics. Please try again.',
                code: 'UPLOAD_FAILED',
            },
        });
    }
};
exports.uploadLyrics = uploadLyrics;
const getMyUploads = async (req, res) => {
    try {
        const userId = req.user.id;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;
        const uploads = await LyricsUpload_1.LyricsUpload.find({ uploadedBy: userId })
            .populate('reviewedBy', 'name email')
            .sort({ createdAt: -1 })
            .limit(limit)
            .skip(skip);
        const total = await LyricsUpload_1.LyricsUpload.countDocuments({ uploadedBy: userId });
        const response = {
            success: true,
            data: {
                uploads: uploads.map((upload) => upload.toJSON()),
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit),
                },
            },
        };
        res.json(response);
    }
    catch (error) {
        console.error('Get my uploads error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to retrieve uploads.',
                code: 'FETCH_FAILED',
            },
        });
    }
};
exports.getMyUploads = getMyUploads;
const getSongLyrics = async (req, res) => {
    try {
        const { songTitle } = req.params;
        if (!songTitle) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Song title is required.',
                    code: 'MISSING_SONG_TITLE',
                },
            });
            return;
        }
        const approvedLyrics = await LyricsUpload_1.LyricsUpload.find({
            songTitle: { $regex: new RegExp(`^${songTitle}$`, 'i') },
            status: 'approved',
        }).sort({ language: 1 });
        const lyricsImages = {};
        approvedLyrics.forEach((lyrics) => {
            const lang = lyrics.language;
            if (lang === 'english' || lang === 'kannada') {
                lyricsImages[lang] = lyrics.s3Url;
            }
        });
        const song = await Song_1.Song.findOne({
            title: { $regex: new RegExp(`^${songTitle}$`, 'i') },
            isActive: true,
        });
        const response = {
            success: true,
            data: {
                songTitle,
                lyricsImages,
                textLyrics: song?.lyrics,
                song: song?.toJSON(),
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
const deleteLyricsUpload = async (req, res) => {
    try {
        const { uploadId } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;
        const upload = await LyricsUpload_1.LyricsUpload.findById(uploadId);
        if (!upload) {
            res.status(404).json({
                success: false,
                error: {
                    message: 'Lyrics upload not found.',
                    code: 'NOT_FOUND',
                },
            });
            return;
        }
        if (upload.uploadedBy.toString() !== userId && userRole !== 'admin') {
            res.status(403).json({
                success: false,
                error: {
                    message: 'You can only delete your own uploads.',
                    code: 'INSUFFICIENT_PERMISSIONS',
                },
            });
            return;
        }
        if (upload.status === 'approved') {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Cannot delete approved lyrics. Use replacement instead.',
                    code: 'CANNOT_DELETE_APPROVED',
                },
            });
            return;
        }
        if (s3Service) {
            try {
                await s3Service.deleteFile(upload.s3Key);
            }
            catch (s3Error) {
                console.error('Error deleting file from S3:', s3Error);
            }
        }
        await LyricsUpload_1.LyricsUpload.findByIdAndDelete(uploadId);
        res.json({
            success: true,
            message: 'Lyrics upload deleted successfully.',
        });
    }
    catch (error) {
        console.error('Delete lyrics upload error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to delete lyrics upload.',
                code: 'DELETE_FAILED',
            },
        });
    }
};
exports.deleteLyricsUpload = deleteLyricsUpload;
//# sourceMappingURL=lyricsController.js.map