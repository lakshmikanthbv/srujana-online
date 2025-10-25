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
exports.Song = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const collectionNaming_1 = require("../utils/collectionNaming");
const songSchema = new mongoose_1.Schema({
    title: {
        type: String,
        required: [true, 'Song title is required'],
        trim: true,
        minlength: [1, 'Title must be at least 1 character long'],
        maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    titleKannada: {
        type: String,
        trim: true,
        maxlength: [200, 'Kannada title cannot exceed 200 characters'],
    },
    category: {
        type: String,
        required: [true, 'Category is required'],
        enum: {
            values: [
                'Bhava Geete',
                'Janapada Geete',
                'Devara Naama',
                'Tatva Geete',
                'Desha Bhakti Geete',
                'Others',
            ],
            message: 'Category must be one of: Bhava Geete, Janapada Geete, Devara Naama, Tatva Geete, Desha Bhakti Geete, Others',
        },
    },
    description: {
        type: String,
        trim: true,
        maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    tags: {
        type: [String],
        default: [],
        validate: {
            validator: function (tags) {
                return tags.every(tag => tag.trim().length > 0 && tag.length <= 50);
            },
            message: 'Each tag must be between 1 and 50 characters',
        },
    },
    songFileUrl: {
        type: String,
        trim: true,
        validate: {
            validator: function (url) {
                if (!url)
                    return true;
                try {
                    new URL(url);
                    return true;
                }
                catch {
                    return false;
                }
            },
            message: 'Please provide a valid song file URL',
        },
    },
    youtubeUrl: {
        type: String,
        trim: true,
        validate: {
            validator: function (url) {
                if (!url)
                    return true;
                const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)[a-zA-Z0-9_-]{11}(&.*)?$/;
                return youtubeRegex.test(url);
            },
            message: 'Please provide a valid YouTube URL',
        },
    },
    lyricsFileUrl: {
        type: String,
        trim: true,
        validate: {
            validator: function (url) {
                if (!url)
                    return true;
                try {
                    new URL(url);
                    return true;
                }
                catch {
                    return false;
                }
            },
            message: 'Please provide a valid lyrics file URL',
        },
    },
    thumbnailUrl: {
        type: String,
        trim: true,
        validate: {
            validator: function (url) {
                if (!url)
                    return true;
                try {
                    new URL(url);
                    return true;
                }
                catch {
                    return false;
                }
            },
            message: 'Please provide a valid thumbnail URL',
        },
    },
    lastUpdatedDate: {
        type: Date,
        default: Date.now,
        required: [true, 'Last updated date is required'],
    },
    songFileMetadata: {
        originalName: String,
        size: Number,
        mimeType: String,
        duration: Number,
    },
    lyricsFileMetadata: {
        originalName: String,
        size: Number,
        mimeType: String,
        dimensions: {
            width: Number,
            height: Number,
        },
    },
    thumbnailFileMetadata: {
        originalName: String,
        size: Number,
        mimeType: String,
        dimensions: {
            width: Number,
            height: Number,
        },
    },
    youtubeMetadata: {
        title: String,
        thumbnail: String,
        duration: Number,
        channelName: String,
    },
    lyrics: {
        type: String,
        trim: true,
        maxlength: [10000, 'Lyrics cannot exceed 10000 characters'],
    },
    lyricsImages: {
        english: {
            type: String,
            trim: true,
            validate: {
                validator: function (url) {
                    if (!url)
                        return true;
                    try {
                        new URL(url);
                        return true;
                    }
                    catch {
                        return false;
                    }
                },
                message: 'Please provide a valid English lyrics image URL',
            },
        },
        kannada: {
            type: String,
            trim: true,
            validate: {
                validator: function (url) {
                    if (!url)
                        return true;
                    try {
                        new URL(url);
                        return true;
                    }
                    catch {
                        return false;
                    }
                },
                message: 'Please provide a valid Kannada lyrics image URL',
            },
        },
    },
    status: {
        type: String,
        enum: {
            values: ['draft', 'published', 'archived'],
            message: 'Status must be one of: draft, published, archived',
        },
        default: 'draft',
    },
    isActive: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true,
    collection: (0, collectionNaming_1.getCollectionName)('songs'),
    toJSON: {
        transform: function (_doc, ret) {
            delete ret.__v;
            return ret;
        },
    },
});
songSchema.pre('validate', function () {
    const hasContent = !!(this.songFileUrl ||
        this.youtubeUrl ||
        this.lyricsFileUrl);
    if (!hasContent) {
        this.invalidate('content', 'At least one content type is required: songFileUrl, youtubeUrl, or lyricsFileUrl');
    }
});
songSchema.pre('save', function () {
    if (this.isModified() && !this.isNew) {
        this.lastUpdatedDate = new Date();
    }
});
songSchema.index({ category: 1, isActive: 1 });
songSchema.index({ isActive: 1, createdAt: -1 });
songSchema.index({ tags: 1, isActive: 1 });
songSchema.index({ lastUpdatedDate: -1 });
songSchema.index({ title: 'text', description: 'text', tags: 'text' }, {
    weights: {
        title: 10,
        description: 5,
        tags: 3,
    },
    name: 'song_search_index',
});
songSchema.statics.findActiveSongs = function (filter = {}) {
    return this.find({ ...filter, isActive: true });
};
songSchema.statics.findByCategory = function (category) {
    return this.find({ category, isActive: true }).sort({ lastUpdatedDate: -1 });
};
songSchema.statics.searchSongs = function (searchTerm) {
    return this.find({
        $and: [
            { isActive: true },
            {
                $or: [
                    { title: { $regex: searchTerm, $options: 'i' } },
                    { description: { $regex: searchTerm, $options: 'i' } },
                    { tags: { $in: [new RegExp(searchTerm, 'i')] } },
                ],
            },
        ],
    }).sort({ lastUpdatedDate: -1 });
};
songSchema.statics.findByTitle = function (title) {
    return this.findOne({
        title: { $regex: new RegExp(`^${title}$`, 'i') },
        isActive: true,
    });
};
songSchema.statics.findOrCreateForLyrics = function (title, category, description) {
    return this.findOneAndUpdate({ title: { $regex: new RegExp(`^${title}$`, 'i') } }, {
        $setOnInsert: {
            title,
            category,
            description: description || 'Lyrics available as image',
            tags: [],
            lyricsFileUrl: '',
            lastUpdatedDate: new Date(),
            isActive: true,
        },
    }, {
        upsert: true,
        new: true,
        runValidators: false,
    });
};
songSchema.methods.toggleActive = function () {
    this.isActive = !this.isActive;
    return this.save();
};
songSchema.methods.updateLyricsImages = function (language, imageUrl) {
    if (!this.lyricsImages) {
        this.lyricsImages = {};
    }
    this.lyricsImages[language] = imageUrl;
    return this.save();
};
songSchema.methods.removeLyricsImage = function (language) {
    if (this.lyricsImages && this.lyricsImages[language]) {
        this.lyricsImages[language] = undefined;
        return this.save();
    }
    return Promise.resolve(this);
};
songSchema.methods.hasContent = function () {
    return !!(this.songFileUrl ||
        this.youtubeUrl ||
        this.lyricsFileUrl ||
        (this.lyricsImages &&
            (this.lyricsImages.english || this.lyricsImages.kannada)));
};
songSchema.methods.updateMetadata = function (type, metadata) {
    switch (type) {
        case 'song':
            this.songFileMetadata = metadata;
            break;
        case 'lyrics':
            this.lyricsFileMetadata = metadata;
            break;
        case 'thumbnail':
            this.thumbnailFileMetadata = metadata;
            break;
    }
    return this.save();
};
songSchema.methods.addTags = function (newTags) {
    const uniqueTags = [...new Set([...this.tags, ...newTags])];
    this.tags = uniqueTags.filter(tag => tag.trim().length > 0);
    return this.save();
};
songSchema.methods.removeTags = function (tagsToRemove) {
    this.tags = this.tags.filter((tag) => !tagsToRemove.includes(tag));
    return this.save();
};
exports.Song = mongoose_1.default.model('Song', songSchema);
exports.default = exports.Song;
//# sourceMappingURL=Song.js.map