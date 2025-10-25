"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateUserGSIKeys = exports.generateEmailGSIKeys = exports.generateCategoryGSIKeys = void 0;
exports.legacySongToDynamoItem = legacySongToDynamoItem;
exports.legacyUserToDynamoItem = legacyUserToDynamoItem;
exports.dynamoItemToAPISong = dynamoItemToAPISong;
exports.dynamoItemToAPIUser = dynamoItemToAPIUser;
exports.dynamoItemToCategoryStats = dynamoItemToCategoryStats;
exports.createSongRequestToDynamoItem = createSongRequestToDynamoItem;
exports.createUserRequestToDynamoItem = createUserRequestToDynamoItem;
exports.createSongUpdateExpression = createSongUpdateExpression;
exports.createUserUpdateExpression = createUserUpdateExpression;
exports.createCategoryItem = createCategoryItem;
exports.createCategoryUpdateExpression = createCategoryUpdateExpression;
exports.buildSongFilterExpression = buildSongFilterExpression;
exports.buildSearchFilterExpression = buildSearchFilterExpression;
const DynamoDBModels_1 = require("./DynamoDBModels");
var DynamoDBModels_2 = require("./DynamoDBModels");
Object.defineProperty(exports, "generateCategoryGSIKeys", { enumerable: true, get: function () { return DynamoDBModels_2.generateCategoryGSIKeys; } });
Object.defineProperty(exports, "generateEmailGSIKeys", { enumerable: true, get: function () { return DynamoDBModels_2.generateEmailGSIKeys; } });
Object.defineProperty(exports, "generateUserGSIKeys", { enumerable: true, get: function () { return DynamoDBModels_2.generateUserGSIKeys; } });
function legacySongToDynamoItem(legacySong) {
    const now = (0, DynamoDBModels_1.getCurrentTimestamp)();
    const createdAt = legacySong.createdAt ? (0, DynamoDBModels_1.dateToTimestamp)(new Date(legacySong.createdAt)) : now;
    const updatedAt = legacySong.updatedAt ? (0, DynamoDBModels_1.dateToTimestamp)(new Date(legacySong.updatedAt)) : now;
    const lastUpdatedDate = legacySong.lastUpdatedDate ? (0, DynamoDBModels_1.dateToTimestamp)(new Date(legacySong.lastUpdatedDate)) : updatedAt;
    const songId = legacySong._id ? legacySong._id.toString() : (0, DynamoDBModels_1.generateSongId)();
    const categoryGSI = (0, DynamoDBModels_1.generateCategoryGSIKeys)(legacySong.category, createdAt);
    const dynamoItem = {
        PK: songId,
        SK: 'SONG',
        title: legacySong.title,
        titleKannada: legacySong.titleKannada,
        category: legacySong.category,
        description: legacySong.description,
        tags: legacySong.tags || [],
        songFileUrl: legacySong.songFileUrl,
        youtubeUrl: legacySong.youtubeUrl,
        lyricsFileUrl: legacySong.lyricsFileUrl,
        thumbnailUrl: legacySong.thumbnailUrl,
        songFileMetadata: legacySong.songFileMetadata,
        lyricsFileMetadata: legacySong.lyricsFileMetadata,
        thumbnailFileMetadata: legacySong.thumbnailFileMetadata,
        youtubeMetadata: legacySong.youtubeMetadata,
        lyrics: legacySong.lyrics,
        lyricsImages: legacySong.lyricsImages,
        status: legacySong.status || 'draft',
        isActive: legacySong.isActive !== undefined ? legacySong.isActive : true,
        uploadedBy: legacySong.uploadedBy,
        createdAt,
        updatedAt,
        lastUpdatedDate,
        GSI1PK: categoryGSI.GSI1PK,
        GSI1SK: categoryGSI.GSI1SK,
    };
    if (legacySong.uploadedBy) {
        const userGSI = (0, DynamoDBModels_1.generateUserGSIKeys)(legacySong.uploadedBy, createdAt);
        dynamoItem.GSI2PK = userGSI.GSI2PK;
        dynamoItem.GSI2SK = userGSI.GSI2SK;
    }
    return dynamoItem;
}
function legacyUserToDynamoItem(legacyUser) {
    const now = (0, DynamoDBModels_1.getCurrentTimestamp)();
    const createdAt = legacyUser.createdAt ? (0, DynamoDBModels_1.dateToTimestamp)(new Date(legacyUser.createdAt)) : now;
    const updatedAt = legacyUser.updatedAt ? (0, DynamoDBModels_1.dateToTimestamp)(new Date(legacyUser.updatedAt)) : now;
    const userId = legacyUser._id ? legacyUser._id.toString() : (0, DynamoDBModels_1.generateUserId)();
    const emailGSI = (0, DynamoDBModels_1.generateEmailGSIKeys)(legacyUser.email);
    return {
        PK: userId,
        SK: 'USER',
        name: legacyUser.name,
        email: legacyUser.email.toLowerCase(),
        password: legacyUser.password,
        role: legacyUser.role || 'student',
        favorites: legacyUser.favorites ? legacyUser.favorites.map((id) => id.toString()) : [],
        createdAt,
        updatedAt,
        lastLogin: legacyUser.lastLogin ? (0, DynamoDBModels_1.dateToTimestamp)(new Date(legacyUser.lastLogin)) : undefined,
        GSI1PK: emailGSI.GSI1PK,
        GSI1SK: emailGSI.GSI1SK,
    };
}
function dynamoItemToAPISong(dynamoItem) {
    return {
        _id: dynamoItem.PK,
        title: dynamoItem.title,
        titleKannada: dynamoItem.titleKannada,
        category: dynamoItem.category,
        description: dynamoItem.description,
        tags: dynamoItem.tags || [],
        songFileUrl: dynamoItem.songFileUrl,
        youtubeUrl: dynamoItem.youtubeUrl,
        lyricsFileUrl: dynamoItem.lyricsFileUrl,
        thumbnailUrl: dynamoItem.thumbnailUrl,
        songFileMetadata: dynamoItem.songFileMetadata,
        lyricsFileMetadata: dynamoItem.lyricsFileMetadata,
        thumbnailFileMetadata: dynamoItem.thumbnailFileMetadata,
        youtubeMetadata: dynamoItem.youtubeMetadata,
        lyrics: dynamoItem.lyrics,
        lyricsImages: dynamoItem.lyricsImages,
        status: dynamoItem.status,
        isActive: dynamoItem.isActive,
        createdAt: (0, DynamoDBModels_1.timestampToDate)(dynamoItem.createdAt),
        updatedAt: (0, DynamoDBModels_1.timestampToDate)(dynamoItem.updatedAt),
        lastUpdatedDate: (0, DynamoDBModels_1.timestampToDate)(dynamoItem.lastUpdatedDate),
    };
}
function dynamoItemToAPIUser(dynamoItem) {
    return {
        _id: dynamoItem.PK,
        name: dynamoItem.name,
        email: dynamoItem.email,
        role: dynamoItem.role,
        favorites: dynamoItem.favorites || [],
        createdAt: (0, DynamoDBModels_1.timestampToDate)(dynamoItem.createdAt),
        updatedAt: (0, DynamoDBModels_1.timestampToDate)(dynamoItem.updatedAt),
    };
}
function dynamoItemToCategoryStats(dynamoItem) {
    return {
        category: dynamoItem.SK,
        songCount: dynamoItem.songCount,
        lastUpdated: (0, DynamoDBModels_1.timestampToDate)(dynamoItem.lastUpdated),
        isActive: dynamoItem.isActive,
    };
}
function createSongRequestToDynamoItem(request, uploadedBy) {
    const now = (0, DynamoDBModels_1.getCurrentTimestamp)();
    const songId = (0, DynamoDBModels_1.generateSongId)();
    const categoryGSI = (0, DynamoDBModels_1.generateCategoryGSIKeys)(request.category, now);
    const dynamoItem = {
        PK: songId,
        SK: 'SONG',
        title: request.title,
        titleKannada: request.titleKannada,
        category: request.category,
        description: request.description,
        tags: request.tags || [],
        songFileUrl: request.songFileUrl,
        youtubeUrl: request.youtubeUrl,
        lyricsFileUrl: request.lyricsFileUrl,
        thumbnailUrl: request.thumbnailUrl,
        songFileMetadata: request.songFileMetadata,
        lyricsFileMetadata: request.lyricsFileMetadata,
        thumbnailFileMetadata: request.thumbnailFileMetadata,
        youtubeMetadata: request.youtubeMetadata,
        lyrics: request.lyrics,
        lyricsImages: request.lyricsImages,
        status: request.status || 'draft',
        isActive: true,
        uploadedBy: uploadedBy || request.uploadedBy,
        createdAt: now,
        updatedAt: now,
        lastUpdatedDate: now,
        GSI1PK: categoryGSI.GSI1PK,
        GSI1SK: categoryGSI.GSI1SK,
    };
    if (uploadedBy || request.uploadedBy) {
        const userId = uploadedBy || request.uploadedBy;
        const userGSI = (0, DynamoDBModels_1.generateUserGSIKeys)(userId, now);
        dynamoItem.GSI2PK = userGSI.GSI2PK;
        dynamoItem.GSI2SK = userGSI.GSI2SK;
    }
    return dynamoItem;
}
function createUserRequestToDynamoItem(request) {
    const now = (0, DynamoDBModels_1.getCurrentTimestamp)();
    const userId = (0, DynamoDBModels_1.generateUserId)();
    const emailGSI = (0, DynamoDBModels_1.generateEmailGSIKeys)(request.email);
    return {
        PK: userId,
        SK: 'USER',
        name: request.name,
        email: request.email.toLowerCase(),
        password: request.password,
        role: request.role || 'student',
        favorites: [],
        createdAt: now,
        updatedAt: now,
        GSI1PK: emailGSI.GSI1PK,
        GSI1SK: emailGSI.GSI1SK,
    };
}
function createSongUpdateExpression(updates, uploadedBy) {
    const updateExpressions = [];
    const attributeNames = {};
    const attributeValues = {};
    let counter = 0;
    const addUpdate = (field, value, dbField) => {
        if (value !== undefined) {
            const attrName = `#attr${counter}`;
            const attrValue = `:val${counter}`;
            attributeNames[attrName] = dbField || field;
            attributeValues[attrValue] = value;
            updateExpressions.push(`${attrName} = ${attrValue}`);
            counter++;
        }
    };
    addUpdate('title', updates.title);
    addUpdate('titleKannada', updates.titleKannada);
    addUpdate('category', updates.category);
    addUpdate('description', updates.description);
    addUpdate('tags', updates.tags);
    addUpdate('songFileUrl', updates.songFileUrl);
    addUpdate('youtubeUrl', updates.youtubeUrl);
    addUpdate('lyricsFileUrl', updates.lyricsFileUrl);
    addUpdate('thumbnailUrl', updates.thumbnailUrl);
    addUpdate('songFileMetadata', updates.songFileMetadata);
    addUpdate('lyricsFileMetadata', updates.lyricsFileMetadata);
    addUpdate('thumbnailFileMetadata', updates.thumbnailFileMetadata);
    addUpdate('youtubeMetadata', updates.youtubeMetadata);
    addUpdate('lyrics', updates.lyrics);
    addUpdate('lyricsImages', updates.lyricsImages);
    addUpdate('status', updates.status);
    addUpdate('isActive', updates.isActive);
    const now = (0, DynamoDBModels_1.getCurrentTimestamp)();
    addUpdate('updatedAt', now);
    addUpdate('lastUpdatedDate', now);
    if (updates.category) {
        const categoryGSI = (0, DynamoDBModels_1.generateCategoryGSIKeys)(updates.category, now);
        addUpdate('GSI1PK', categoryGSI.GSI1PK);
        addUpdate('GSI1SK', categoryGSI.GSI1SK);
    }
    if (uploadedBy) {
        const userGSI = (0, DynamoDBModels_1.generateUserGSIKeys)(uploadedBy, now);
        addUpdate('GSI2PK', userGSI.GSI2PK);
        addUpdate('GSI2SK', userGSI.GSI2SK);
    }
    return {
        UpdateExpression: `SET ${updateExpressions.join(', ')}`,
        ExpressionAttributeNames: attributeNames,
        ExpressionAttributeValues: attributeValues,
    };
}
function createUserUpdateExpression(updates) {
    const updateExpressions = [];
    const attributeNames = {};
    const attributeValues = {};
    let counter = 0;
    const addUpdate = (field, value, dbField) => {
        if (value !== undefined) {
            const attrName = `#attr${counter}`;
            const attrValue = `:val${counter}`;
            attributeNames[attrName] = dbField || field;
            attributeValues[attrValue] = value;
            updateExpressions.push(`${attrName} = ${attrValue}`);
            counter++;
        }
    };
    addUpdate('name', updates.name);
    addUpdate('password', updates.password);
    addUpdate('role', updates.role);
    addUpdate('favorites', updates.favorites);
    const now = (0, DynamoDBModels_1.getCurrentTimestamp)();
    addUpdate('updatedAt', now);
    if (updates.email) {
        const emailGSI = (0, DynamoDBModels_1.generateEmailGSIKeys)(updates.email);
        addUpdate('email', updates.email.toLowerCase());
        addUpdate('GSI1PK', emailGSI.GSI1PK);
        addUpdate('GSI1SK', emailGSI.GSI1SK);
    }
    return {
        UpdateExpression: `SET ${updateExpressions.join(', ')}`,
        ExpressionAttributeNames: attributeNames,
        ExpressionAttributeValues: attributeValues,
    };
}
function createCategoryItem(categoryName, songCount = 0) {
    return {
        PK: 'CATEGORY',
        SK: categoryName,
        songCount,
        lastUpdated: (0, DynamoDBModels_1.getCurrentTimestamp)(),
        isActive: true,
    };
}
function createCategoryUpdateExpression(delta) {
    return {
        UpdateExpression: 'ADD #songCount :delta SET #lastUpdated = :timestamp',
        ExpressionAttributeNames: {
            '#songCount': 'songCount',
            '#lastUpdated': 'lastUpdated',
        },
        ExpressionAttributeValues: {
            ':delta': delta,
            ':timestamp': (0, DynamoDBModels_1.getCurrentTimestamp)(),
        },
    };
}
function buildSongFilterExpression(options) {
    const conditions = [];
    const attributeNames = {};
    const attributeValues = {};
    let counter = 0;
    if (options.isActive !== undefined) {
        const attrName = `#attr${counter}`;
        const attrValue = `:val${counter}`;
        attributeNames[attrName] = 'isActive';
        attributeValues[attrValue] = options.isActive;
        conditions.push(`${attrName} = ${attrValue}`);
        counter++;
    }
    if (options.status) {
        const attrName = `#attr${counter}`;
        const attrValue = `:val${counter}`;
        attributeNames[attrName] = 'status';
        attributeValues[attrValue] = options.status;
        conditions.push(`${attrName} = ${attrValue}`);
        counter++;
    }
    if (options.category) {
        const attrName = `#attr${counter}`;
        const attrValue = `:val${counter}`;
        attributeNames[attrName] = 'category';
        attributeValues[attrValue] = options.category;
        conditions.push(`${attrName} = ${attrValue}`);
        counter++;
    }
    if (conditions.length === 0) {
        return {};
    }
    return {
        FilterExpression: conditions.join(' AND '),
        ExpressionAttributeNames: attributeNames,
        ExpressionAttributeValues: attributeValues,
    };
}
function buildSearchFilterExpression(searchTerm, options) {
    const conditions = [];
    const attributeNames = {};
    const attributeValues = {};
    let counter = 0;
    const normalizedSearchTerm = searchTerm.toLowerCase().trim();
    const searchConditions = [];
    const titleAttrName = `#attr${counter}`;
    const titleAttrValue = `:val${counter}`;
    attributeNames[titleAttrName] = 'title';
    attributeValues[titleAttrValue] = normalizedSearchTerm;
    searchConditions.push(`contains(${titleAttrName}, ${titleAttrValue})`);
    counter++;
    const titleKannadaAttrName = `#attr${counter}`;
    const titleKannadaAttrValue = `:val${counter}`;
    attributeNames[titleKannadaAttrName] = 'titleKannada';
    attributeValues[titleKannadaAttrValue] = normalizedSearchTerm;
    searchConditions.push(`contains(${titleKannadaAttrName}, ${titleKannadaAttrValue})`);
    counter++;
    const descAttrName = `#attr${counter}`;
    const descAttrValue = `:val${counter}`;
    attributeNames[descAttrName] = 'description';
    attributeValues[descAttrValue] = normalizedSearchTerm;
    searchConditions.push(`contains(${descAttrName}, ${descAttrValue})`);
    counter++;
    const tagsAttrName = `#attr${counter}`;
    const tagsAttrValue = `:val${counter}`;
    attributeNames[tagsAttrName] = 'tags';
    attributeValues[tagsAttrValue] = normalizedSearchTerm;
    searchConditions.push(`contains(${tagsAttrName}, ${tagsAttrValue})`);
    counter++;
    conditions.push(`(${searchConditions.join(' OR ')})`);
    if (options.isActive !== undefined) {
        const attrName = `#attr${counter}`;
        const attrValue = `:val${counter}`;
        attributeNames[attrName] = 'isActive';
        attributeValues[attrValue] = options.isActive;
        conditions.push(`${attrName} = ${attrValue}`);
        counter++;
    }
    if (options.status) {
        const attrName = `#attr${counter}`;
        const attrValue = `:val${counter}`;
        attributeNames[attrName] = 'status';
        attributeValues[attrValue] = options.status;
        conditions.push(`${attrName} = ${attrValue}`);
        counter++;
    }
    if (options.category) {
        const attrName = `#attr${counter}`;
        const attrValue = `:val${counter}`;
        attributeNames[attrName] = 'category';
        attributeValues[attrValue] = options.category;
        conditions.push(`${attrName} = ${attrValue}`);
        counter++;
    }
    return {
        FilterExpression: conditions.join(' AND '),
        ExpressionAttributeNames: attributeNames,
        ExpressionAttributeValues: attributeValues,
    };
}
//# sourceMappingURL=DynamoDBTransformations.js.map