"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.USER_ROLES = exports.SONG_STATUS = exports.SONG_CATEGORIES = exports.TABLE_NAMES = void 0;
exports.validateSongCategory = validateSongCategory;
exports.validateSongStatus = validateSongStatus;
exports.validateUserRole = validateUserRole;
exports.validateEmail = validateEmail;
exports.validateYouTubeUrl = validateYouTubeUrl;
exports.validateUrl = validateUrl;
exports.generateSongId = generateSongId;
exports.generateUserId = generateUserId;
exports.getCurrentTimestamp = getCurrentTimestamp;
exports.timestampToDate = timestampToDate;
exports.dateToTimestamp = dateToTimestamp;
exports.generateCategoryGSIKeys = generateCategoryGSIKeys;
exports.generateUserGSIKeys = generateUserGSIKeys;
exports.generateEmailGSIKeys = generateEmailGSIKeys;
exports.validateSongContent = validateSongContent;
exports.validateSongData = validateSongData;
exports.validateUserData = validateUserData;
const uuid_1 = require("uuid");
const config_1 = __importDefault(require("../config"));
exports.TABLE_NAMES = {
    SONGS: `${config_1.default.DYNAMODB_TABLE_PREFIX}-Songs`,
    USERS: `${config_1.default.DYNAMODB_TABLE_PREFIX}-Users`,
    CATEGORIES: `${config_1.default.DYNAMODB_TABLE_PREFIX}-Categories`,
};
exports.SONG_CATEGORIES = [
    'Bhava Geete',
    'Janapada Geete',
    'Devara Naama',
    'Tatva Geete',
    'Desha Bhakti Geete',
    'Others',
];
exports.SONG_STATUS = ['draft', 'published', 'archived'];
exports.USER_ROLES = ['student', 'admin'];
function validateSongCategory(category) {
    return exports.SONG_CATEGORIES.includes(category);
}
function validateSongStatus(status) {
    return exports.SONG_STATUS.includes(status);
}
function validateUserRole(role) {
    return exports.USER_ROLES.includes(role);
}
function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}
function validateYouTubeUrl(url) {
    const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)[a-zA-Z0-9_-]{11}(&.*)?$/;
    return youtubeRegex.test(url);
}
function validateUrl(url) {
    try {
        new URL(url);
        return true;
    }
    catch {
        return false;
    }
}
function generateSongId() {
    return `song_${(0, uuid_1.v4)()}`;
}
function generateUserId() {
    return `user_${(0, uuid_1.v4)()}`;
}
function getCurrentTimestamp() {
    return Math.floor(Date.now() / 1000);
}
function timestampToDate(timestamp) {
    return new Date(timestamp * 1000);
}
function dateToTimestamp(date) {
    return Math.floor(date.getTime() / 1000);
}
function generateCategoryGSIKeys(category, createdAt) {
    return {
        GSI1PK: `CATEGORY#${category}`,
        GSI1SK: createdAt.toString().padStart(10, '0'),
    };
}
function generateUserGSIKeys(userId, createdAt) {
    return {
        GSI2PK: `USER#${userId}`,
        GSI2SK: createdAt.toString().padStart(10, '0'),
    };
}
function generateEmailGSIKeys(email) {
    return {
        GSI1PK: `EMAIL#${email.toLowerCase()}`,
        GSI1SK: 'USER',
    };
}
function validateSongContent(song) {
    const errors = [];
    const hasContent = !!(song.songFileUrl ||
        song.youtubeUrl ||
        song.lyricsFileUrl ||
        (song.lyricsImages && (song.lyricsImages.english || song.lyricsImages.kannada)));
    if (!hasContent) {
        errors.push('At least one content type is required: songFileUrl, youtubeUrl, lyricsFileUrl, or lyricsImages');
    }
    if (song.songFileUrl && !validateUrl(song.songFileUrl)) {
        errors.push('Invalid song file URL');
    }
    if (song.youtubeUrl && !validateYouTubeUrl(song.youtubeUrl)) {
        errors.push('Invalid YouTube URL');
    }
    if (song.lyricsFileUrl && !validateUrl(song.lyricsFileUrl)) {
        errors.push('Invalid lyrics file URL');
    }
    if (song.thumbnailUrl && !validateUrl(song.thumbnailUrl)) {
        errors.push('Invalid thumbnail URL');
    }
    if (song.lyricsImages?.english && !validateUrl(song.lyricsImages.english)) {
        errors.push('Invalid English lyrics image URL');
    }
    if (song.lyricsImages?.kannada && !validateUrl(song.lyricsImages.kannada)) {
        errors.push('Invalid Kannada lyrics image URL');
    }
    return {
        isValid: errors.length === 0,
        errors,
    };
}
function validateSongData(song) {
    const errors = [];
    if (!song.title || song.title.trim().length === 0) {
        errors.push('Title is required');
    }
    else if (song.title.length > 200) {
        errors.push('Title cannot exceed 200 characters');
    }
    if (!song.category) {
        errors.push('Category is required');
    }
    else if (!validateSongCategory(song.category)) {
        errors.push('Invalid category');
    }
    if (song.titleKannada && song.titleKannada.length > 200) {
        errors.push('Kannada title cannot exceed 200 characters');
    }
    if (song.description && song.description.length > 1000) {
        errors.push('Description cannot exceed 1000 characters');
    }
    if (song.lyrics && song.lyrics.length > 10000) {
        errors.push('Lyrics cannot exceed 10000 characters');
    }
    if (song.status && !validateSongStatus(song.status)) {
        errors.push('Invalid status');
    }
    if (song.tags) {
        const invalidTags = song.tags.filter(tag => !tag.trim() || tag.length > 50);
        if (invalidTags.length > 0) {
            errors.push('Each tag must be between 1 and 50 characters');
        }
    }
    const contentValidation = validateSongContent(song);
    errors.push(...contentValidation.errors);
    return {
        isValid: errors.length === 0,
        errors,
    };
}
function validateUserData(user) {
    const errors = [];
    if (!user.name || user.name.trim().length === 0) {
        errors.push('Name is required');
    }
    else if (user.name.length < 2) {
        errors.push('Name must be at least 2 characters long');
    }
    else if (user.name.length > 100) {
        errors.push('Name cannot exceed 100 characters');
    }
    if (!user.email || user.email.trim().length === 0) {
        errors.push('Email is required');
    }
    else if (!validateEmail(user.email)) {
        errors.push('Invalid email format');
    }
    if (!user.password || user.password.length === 0) {
        errors.push('Password is required');
    }
    else if (user.password.length < 6) {
        errors.push('Password must be at least 6 characters long');
    }
    if (user.role && !validateUserRole(user.role)) {
        errors.push('Invalid user role');
    }
    return {
        isValid: errors.length === 0,
        errors,
    };
}
//# sourceMappingURL=DynamoDBModels.js.map