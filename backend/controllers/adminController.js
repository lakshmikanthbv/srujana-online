"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.batchProcessUploads = exports.replaceLyrics = exports.getSongLyricsUploads = exports.approveLyricsUpload = exports.getPendingLyricsUploads = void 0;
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
const getPendingLyricsUploads = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 50;
        const skip = (page - 1) * limit;
        const status = req.query.status || 'pending';
        const query = {};
        if (status && ['pending', 'approved', 'rejected'].includes(status)) {
            query.status = status;
        }
        const uploads = await LyricsUpload_1.LyricsUpload.find(query)
            .populate('uploadedBy', 'name email')
            .populate('reviewedBy', 'name email')
            .sort({ createdAt: -1 })
            .limit(limit)
            .skip(skip);
        const total = await LyricsUpload_1.LyricsUpload.countDocuments(query);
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
        console.error('Get pending lyrics uploads error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to retrieve lyrics uploads.',
                code: 'FETCH_FAILED',
            },
        });
    }
};
exports.getPendingLyricsUploads = getPendingLyricsUploads;
const approveLyricsUpload = async (req, res) => {
    try {
        const { uploadId } = req.params;
        const { approved, rejectionReason } = req.body;
        const adminId = req.user.id;
        if (typeof approved !== 'boolean') {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Approved field must be a boolean value.',
                    code: 'INVALID_APPROVED_VALUE',
                },
            });
            return;
        }
        if (!approved && !rejectionReason) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Rejection reason is required when rejecting an upload.',
                    code: 'MISSING_REJECTION_REASON',
                },
            });
            return;
        }
        const upload = await LyricsUpload_1.LyricsUpload.findById(uploadId).populate('uploadedBy', 'name email');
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
        if (upload.status !== 'pending') {
            res.status(400).json({
                success: false,
                error: {
                    message: `Upload has already been ${upload.status}.`,
                    code: 'ALREADY_REVIEWED',
                },
            });
            return;
        }
        let updatedSong = null;
        if (approved) {
            const existingApproved = await LyricsUpload_1.LyricsUpload.findOne({
                songTitle: { $regex: new RegExp(`^${upload.songTitle}$`, 'i') },
                language: upload.language,
                status: 'approved',
                _id: { $ne: uploadId },
            });
            if (existingApproved) {
                if (upload.isReplacement && upload.replacedLyricsId) {
                    await LyricsUpload_1.LyricsUpload.findByIdAndUpdate(upload.replacedLyricsId, {
                        status: 'replaced',
                        reviewedAt: new Date(),
                    });
                }
                else {
                    res.status(409).json({
                        success: false,
                        error: {
                            message: `${upload.language.charAt(0).toUpperCase() + upload.language.slice(1)} lyrics already approved for "${upload.songTitle}".`,
                            code: 'LYRICS_ALREADY_APPROVED',
                        },
                    });
                    return;
                }
            }
            upload.status = 'approved';
            upload.reviewedBy = adminId;
            upload.reviewedAt = new Date();
            await upload.save();
            let song = await Song_1.Song.findOne({
                title: { $regex: new RegExp(`^${upload.songTitle}$`, 'i') },
                isActive: true,
            });
            if (!song) {
                song = new Song_1.Song({
                    title: upload.songTitle,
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
            song.lyricsImages[upload.language] = upload.s3Url;
            await song.save();
            updatedSong = song.toJSON();
        }
        else {
            upload.status = 'rejected';
            upload.reviewedBy = adminId;
            upload.reviewedAt = new Date();
            upload.rejectionReason = rejectionReason;
            await upload.save();
            if (s3Service) {
                try {
                    await s3Service.deleteFile(upload.s3Key);
                }
                catch (s3Error) {
                    console.error('Error deleting rejected file from S3:', s3Error);
                }
            }
        }
        const response = {
            success: true,
            upload: upload.toJSON(),
            ...(updatedSong && { song: updatedSong }),
        };
        res.json(response);
    }
    catch (error) {
        console.error('Approve lyrics upload error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to process lyrics approval.',
                code: 'APPROVAL_FAILED',
            },
        });
    }
};
exports.approveLyricsUpload = approveLyricsUpload;
const getSongLyricsUploads = async (req, res) => {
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
        const uploads = await LyricsUpload_1.LyricsUpload.find({
            songTitle: { $regex: new RegExp(`^${songTitle}$`, 'i') },
        })
            .populate('uploadedBy', 'name email')
            .populate('reviewedBy', 'name email')
            .sort({ createdAt: -1 });
        const response = {
            success: true,
            data: {
                songTitle,
                uploads: uploads.map((upload) => upload.toJSON()),
            },
        };
        res.json(response);
    }
    catch (error) {
        console.error('Get song lyrics uploads error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to retrieve song lyrics uploads.',
                code: 'FETCH_FAILED',
            },
        });
    }
};
exports.getSongLyricsUploads = getSongLyricsUploads;
const replaceLyrics = async (req, res) => {
    try {
        const { approvedUploadId } = req.params;
        const adminId = req.user.id;
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'No replacement file uploaded.',
                    code: 'NO_FILE',
                },
            });
            return;
        }
        if (!s3Service) {
            res.status(503).json({
                success: false,
                error: {
                    message: 'File upload service is not available.',
                    code: 'SERVICE_UNAVAILABLE',
                },
            });
            return;
        }
        const approvedUpload = await LyricsUpload_1.LyricsUpload.findById(approvedUploadId);
        if (!approvedUpload || approvedUpload.status !== 'approved') {
            res.status(404).json({
                success: false,
                error: {
                    message: 'Approved lyrics upload not found.',
                    code: 'NOT_FOUND',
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
        const s3Key = s3Service.generateLyricsKey(approvedUpload.songTitle, approvedUpload.language, req.file.originalname);
        const uploadResult = await s3Service.uploadFile(req.file.buffer, s3Key, req.file.mimetype);
        const newUpload = new LyricsUpload_1.LyricsUpload({
            songTitle: approvedUpload.songTitle,
            language: approvedUpload.language,
            uploadedBy: adminId,
            fileName: req.file.originalname,
            s3Key: uploadResult.key,
            s3Url: uploadResult.url,
            fileSize: uploadResult.size,
            mimeType: req.file.mimetype,
            status: 'approved',
            reviewedBy: adminId,
            reviewedAt: new Date(),
            isReplacement: true,
            replacedLyricsId: approvedUploadId,
        });
        await newUpload.save();
        approvedUpload.status = 'replaced';
        approvedUpload.reviewedAt = new Date();
        await approvedUpload.save();
        const song = await Song_1.Song.findOne({
            title: { $regex: new RegExp(`^${approvedUpload.songTitle}$`, 'i') },
            isActive: true,
        });
        if (song) {
            if (!song.lyricsImages) {
                song.lyricsImages = {};
            }
            song.lyricsImages[approvedUpload.language] =
                uploadResult.url;
            await song.save();
        }
        if (s3Service) {
            try {
                await s3Service.deleteFile(approvedUpload.s3Key);
            }
            catch (s3Error) {
                console.error('Error deleting old file from S3:', s3Error);
            }
        }
        const response = {
            success: true,
            data: {
                newUpload: newUpload.toJSON(),
                replacedUpload: approvedUpload.toJSON(),
                song: song?.toJSON(),
            },
            message: 'Lyrics replaced successfully.',
        };
        res.json(response);
    }
    catch (error) {
        console.error('Replace lyrics error:', error);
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
                message: 'Failed to replace lyrics.',
                code: 'REPLACEMENT_FAILED',
            },
        });
    }
};
exports.replaceLyrics = replaceLyrics;
const batchProcessUploads = async (req, res) => {
    try {
        const { uploadIds, action, rejectionReason } = req.body;
        const adminId = req.user.id;
        if (!Array.isArray(uploadIds) || uploadIds.length === 0) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Upload IDs array is required.',
                    code: 'MISSING_UPLOAD_IDS',
                },
            });
            return;
        }
        if (!['approve', 'reject'].includes(action)) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Action must be either "approve" or "reject".',
                    code: 'INVALID_ACTION',
                },
            });
            return;
        }
        if (action === 'reject' && !rejectionReason) {
            res.status(400).json({
                success: false,
                error: {
                    message: 'Rejection reason is required for batch rejection.',
                    code: 'MISSING_REJECTION_REASON',
                },
            });
            return;
        }
        const results = {
            processed: 0,
            errors: [],
            updatedSongs: [],
        };
        for (const uploadId of uploadIds) {
            try {
                const upload = await LyricsUpload_1.LyricsUpload.findById(uploadId);
                if (!upload || upload.status !== 'pending') {
                    results.errors.push(`Upload ${uploadId}: Not found or already processed`);
                    continue;
                }
                if (action === 'approve') {
                    const existingApproved = await LyricsUpload_1.LyricsUpload.findOne({
                        songTitle: { $regex: new RegExp(`^${upload.songTitle}$`, 'i') },
                        language: upload.language,
                        status: 'approved',
                        _id: { $ne: uploadId },
                    });
                    if (existingApproved && !upload.isReplacement) {
                        results.errors.push(`Upload ${uploadId}: Lyrics already approved for this song and language`);
                        continue;
                    }
                    upload.status = 'approved';
                    upload.reviewedBy = adminId;
                    upload.reviewedAt = new Date();
                    await upload.save();
                    let song = await Song_1.Song.findOne({
                        title: { $regex: new RegExp(`^${upload.songTitle}$`, 'i') },
                        isActive: true,
                    });
                    if (!song) {
                        song = new Song_1.Song({
                            title: upload.songTitle,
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
                    song.lyricsImages[upload.language] =
                        upload.s3Url;
                    await song.save();
                    results.updatedSongs.push(song.toJSON());
                }
                else {
                    upload.status = 'rejected';
                    upload.reviewedBy = adminId;
                    upload.reviewedAt = new Date();
                    upload.rejectionReason = rejectionReason;
                    await upload.save();
                    if (s3Service) {
                        try {
                            await s3Service.deleteFile(upload.s3Key);
                        }
                        catch (s3Error) {
                            console.error(`Error deleting file ${upload.s3Key} from S3:`, s3Error);
                        }
                    }
                }
                results.processed++;
            }
            catch (error) {
                console.error(`Error processing upload ${uploadId}:`, error);
                results.errors.push(`Upload ${uploadId}: Processing failed`);
            }
        }
        const response = {
            success: true,
            data: results,
            message: `Batch ${action} completed. Processed: ${results.processed}, Errors: ${results.errors.length}`,
        };
        res.json(response);
    }
    catch (error) {
        console.error('Batch process uploads error:', error);
        res.status(500).json({
            success: false,
            error: {
                message: 'Failed to process batch action.',
                code: 'BATCH_FAILED',
            },
        });
    }
};
exports.batchProcessUploads = batchProcessUploads;
//# sourceMappingURL=adminController.js.map