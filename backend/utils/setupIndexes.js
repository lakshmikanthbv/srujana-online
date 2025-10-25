"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupDatabaseIndexes = setupDatabaseIndexes;
exports.dropCustomIndexes = dropCustomIndexes;
exports.getIndexInfo = getIndexInfo;
const Song_1 = require("../models/Song");
const LyricsUpload_1 = require("../models/LyricsUpload");
async function setupDatabaseIndexes() {
    try {
        console.log('🔧 Setting up database indexes...');
        await Song_1.Song.collection.createIndex({ category: 1, isActive: 1 });
        await Song_1.Song.collection.createIndex({ isActive: 1, createdAt: -1 });
        await Song_1.Song.collection.createIndex({ title: 'text', artist: 'text', lyrics: 'text' }, {
            weights: {
                title: 10,
                artist: 5,
                lyrics: 1,
            },
            name: 'song_search_index',
        });
        await Song_1.Song.collection.createIndex({ title: 1 });
        await LyricsUpload_1.LyricsUpload.collection.createIndex({ songTitle: 1, language: 1 });
        await LyricsUpload_1.LyricsUpload.collection.createIndex({ status: 1, createdAt: -1 });
        await LyricsUpload_1.LyricsUpload.collection.createIndex({ uploadedBy: 1, createdAt: -1 });
        await LyricsUpload_1.LyricsUpload.collection.createIndex({ reviewedBy: 1, reviewedAt: -1 });
        await LyricsUpload_1.LyricsUpload.collection.createIndex({ s3Key: 1 }, { unique: true });
        await LyricsUpload_1.LyricsUpload.collection.createIndex({ songTitle: 1, language: 1, status: 1 }, {
            unique: true,
            partialFilterExpression: { status: 'approved' },
            name: 'unique_approved_lyrics_per_song_language',
        });
        console.log('✅ Database indexes created successfully');
    }
    catch (error) {
        console.error('❌ Error setting up database indexes:', error);
        throw error;
    }
}
async function dropCustomIndexes() {
    try {
        console.log('🗑️  Dropping custom database indexes...');
        const songIndexes = await Song_1.Song.collection.listIndexes().toArray();
        const lyricsIndexes = await LyricsUpload_1.LyricsUpload.collection.listIndexes().toArray();
        for (const index of songIndexes) {
            if (index.name !== '_id_') {
                await Song_1.Song.collection.dropIndex(index.name);
            }
        }
        for (const index of lyricsIndexes) {
            if (index.name !== '_id_') {
                await LyricsUpload_1.LyricsUpload.collection.dropIndex(index.name);
            }
        }
        console.log('✅ Custom indexes dropped successfully');
    }
    catch (error) {
        console.error('❌ Error dropping indexes:', error);
        throw error;
    }
}
async function getIndexInfo() {
    try {
        console.log('📊 Database Index Information:');
        const songIndexes = await Song_1.Song.collection.listIndexes().toArray();
        const lyricsIndexes = await LyricsUpload_1.LyricsUpload.collection.listIndexes().toArray();
        console.log('\n📚 Song Collection Indexes:');
        songIndexes.forEach(index => {
            console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
        });
        console.log('\n📝 LyricsUpload Collection Indexes:');
        lyricsIndexes.forEach(index => {
            console.log(`  - ${index.name}: ${JSON.stringify(index.key)}`);
        });
    }
    catch (error) {
        console.error('❌ Error getting index information:', error);
        throw error;
    }
}
exports.default = setupDatabaseIndexes;
//# sourceMappingURL=setupIndexes.js.map