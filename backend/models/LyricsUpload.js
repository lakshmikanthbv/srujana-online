"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.LyricsUpload = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const collectionNaming_1 = require("../utils/collectionNaming");
const lyricsUploadSchema = new mongoose_1.Schema({
    songTitle: {
        type: String,
        required: [true, 'Song title is required'],
        trim: true,
        minlength: [1, 'Song title must be at least 1 character long'],
        maxlength: [200, 'Song title cannot exceed 200 characters'],
    },
    language: {
        type: String,
        required: [true, 'Language is required'],
        enum: {
            values: ['english', 'kannada'],
            message: 'Language must be either english or kannada',
        },
    },
    uploadedBy: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Uploader user ID is required'],
    },
    fileName: {
        type: String,
        required: [true, 'File name is required'],
        trim: true,
        maxlength: [255, 'File name cannot exceed 255 characters'],
    },
    s3Key: {
        type: String,
        required: [true, 'S3 key is required'],
        trim: true,
    },
    s3Url: {
        type: String,
        required: [true, 'S3 URL is required'],
        trim: true,
        validate: {
            validator: function (url) {
                try {
                    new URL(url);
                    return true;
                }
                catch {
                    return false;
                }
            },
            message: 'Please provide a valid S3 URL',
        },
    },
    fileSize: {
        type: Number,
        required: [true, 'File size is required'],
        min: [1, 'File size must be at least 1 byte'],
        max: [50 * 1024, 'File size cannot exceed 50KB'],
    },
    mimeType: {
        type: String,
        required: [true, 'MIME type is required'],
        enum: {
            values: [
                'image/jpeg',
                'image/jpg',
                'image/png',
                'image/gif',
                'image/webp',
            ],
            message: 'Only image files (JPEG, PNG, GIF, WebP) are allowed',
        },
    },
    status: {
        type: String,
        required: [true, 'Status is required'],
        enum: {
            values: ['pending', 'approved', 'rejected'],
            message: 'Status must be pending, approved, or rejected',
        },
        default: 'pending',
    },
    reviewedBy: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        validate: {
            validator: function (reviewerId) {
                if ((this.status === 'approved' || this.status === 'rejected') &&
                    !reviewerId) {
                    return false;
                }
                return true;
            },
            message: 'Reviewer is required when status is approved or rejected',
        },
    },
    reviewedAt: {
        type: Date,
        validate: {
            validator: function (reviewedAt) {
                if ((this.status === 'approved' || this.status === 'rejected') &&
                    !reviewedAt) {
                    return false;
                }
                return true;
            },
            message: 'Review date is required when status is approved or rejected',
        },
    },
    rejectionReason: {
        type: String,
        trim: true,
        maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
        validate: {
            validator: function (reason) {
                if (this.status === 'rejected' && !reason) {
                    return false;
                }
                return true;
            },
            message: 'Rejection reason is required when status is rejected',
        },
    },
    isReplacement: {
        type: Boolean,
        default: false,
    },
    replacedLyricsId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'LyricsUpload',
        validate: {
            validator: function (replacedId) {
                if (this.isReplacement && !replacedId) {
                    return false;
                }
                return true;
            },
            message: 'Replaced lyrics ID is required when this is a replacement upload',
        },
    },
}, {
    timestamps: true,
    collection: (0, collectionNaming_1.getCollectionName)('lyricsUploads'),
    toJSON: {
        transform: function (_doc, ret) {
            delete ret.__v;
            return ret;
        },
    },
});
lyricsUploadSchema.index({ songTitle: 1, language: 1 });
lyricsUploadSchema.index({ status: 1, createdAt: -1 });
lyricsUploadSchema.index({ uploadedBy: 1, createdAt: -1 });
lyricsUploadSchema.index({ reviewedBy: 1, reviewedAt: -1 });
lyricsUploadSchema.index({ s3Key: 1 }, { unique: true });
lyricsUploadSchema.index({ songTitle: 1, language: 1, status: 1 }, {
    unique: true,
    partialFilterExpression: { status: 'approved' },
    name: 'unique_approved_lyrics_per_song_language',
});
lyricsUploadSchema.statics.findPendingUploads = function (limit = 50, skip = 0) {
    return this.find({ status: 'pending' })
        .populate('uploadedBy', 'name email')
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip);
};
lyricsUploadSchema.statics.findBySongTitle = function (songTitle) {
    return this.find({ songTitle })
        .populate('uploadedBy', 'name email')
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 });
};
lyricsUploadSchema.statics.findApprovedLyrics = function (songTitle) {
    return this.find({ songTitle, status: 'approved' }).sort({ language: 1 });
};
lyricsUploadSchema.statics.findUserUploads = function (userId, limit = 20, skip = 0) {
    return this.find({ uploadedBy: userId })
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip);
};
lyricsUploadSchema.methods.approve = function (reviewerId) {
    this.status = 'approved';
    this.reviewedBy = reviewerId;
    this.reviewedAt = new Date();
    this.rejectionReason = undefined;
    return this.save();
};
lyricsUploadSchema.methods.reject = function (reviewerId, reason) {
    this.status = 'rejected';
    this.reviewedBy = reviewerId;
    this.reviewedAt = new Date();
    this.rejectionReason = reason;
    return this.save();
};
lyricsUploadSchema.methods.canBeReplaced = function () {
    return this.status === 'approved';
};
lyricsUploadSchema.pre('save', function (next) {
    if (this.isModified('status') &&
        (this.status === 'approved' || this.status === 'rejected')) {
        if (!this.reviewedAt) {
            this.reviewedAt = new Date();
        }
    }
    next();
});
exports.LyricsUpload = mongoose_1.default.model('LyricsUpload', lyricsUploadSchema);
exports.default = exports.LyricsUpload;
//# sourceMappingURL=LyricsUpload.js.map