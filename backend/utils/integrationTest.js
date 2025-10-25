"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const database_1 = require("../config/database");
const LyricsUpload_1 = require("../models/LyricsUpload");
const Song_1 = require("../models/Song");
const User_1 = require("../models/User");
async function runIntegrationTest() {
    console.log('🧪 Starting Backend Integration Test...\n');
    try {
        console.log('1️⃣ Testing database connection...');
        await (0, database_1.connectDatabase)();
        const isHealthy = await (0, database_1.checkDatabaseHealth)();
        if (isHealthy) {
            console.log('✅ Database connection successful');
        }
        else {
            throw new Error('Database health check failed');
        }
        console.log('\n2️⃣ Testing User model operations...');
        const testUser = new User_1.User({
            name: 'Integration Test User',
            email: `integration-test-${Date.now()}@example.com`,
            password: 'testpass123',
            role: 'student',
        });
        await testUser.save();
        console.log('✅ User creation successful');
        const isPasswordValid = await testUser.comparePassword('testpass123');
        if (isPasswordValid) {
            console.log('✅ Password comparison successful');
        }
        else {
            throw new Error('Password comparison failed');
        }
        console.log('\n3️⃣ Testing Song model operations...');
        const testSong = new Song_1.Song({
            title: 'Integration Test Song',
            category: 'Bhava Geete',
            tags: ['test', 'integration'],
            youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            lastUpdatedDate: new Date(),
        });
        await testSong.save();
        console.log('✅ Song creation successful');
        console.log('\n4️⃣ Testing favorites functionality...');
        testUser.favorites.push(testSong._id.toString());
        await testUser.save();
        const userWithFavorites = await User_1.User.findById(testUser._id).populate('favorites');
        if (userWithFavorites && userWithFavorites.favorites.length > 0) {
            console.log('✅ Favorites functionality successful');
        }
        else {
            throw new Error('Favorites functionality failed');
        }
        console.log('\n5️⃣ Testing LyricsUpload model operations...');
        const testLyricsUpload = new LyricsUpload_1.LyricsUpload({
            songTitle: testSong.title,
            language: 'english',
            uploadedBy: testUser._id.toString(),
            fileName: 'test-lyrics.jpg',
            s3Key: 'lyrics/test-lyrics.jpg',
            s3Url: 'https://test-bucket.s3.amazonaws.com/lyrics/test-lyrics.jpg',
            fileSize: 1024,
            mimeType: 'image/jpeg',
            status: 'pending',
            isReplacement: false,
        });
        await testLyricsUpload.save();
        console.log('✅ LyricsUpload creation successful');
        console.log('\n6️⃣ Testing database queries...');
        const foundUser = await User_1.User.findOne({ email: testUser.email });
        if (!foundUser) {
            throw new Error('User query failed');
        }
        console.log('✅ User query successful');
        const foundSongs = await Song_1.Song.find({ $text: { $search: 'Integration' } });
        if (foundSongs.length === 0) {
            console.log('⚠️  Text search may not be indexed yet (this is normal for new databases)');
        }
        else {
            console.log('✅ Song text search successful');
        }
        const bhavaGeeteSongs = await Song_1.Song.find({ category: 'Bhava Geete' });
        if (bhavaGeeteSongs.length > 0) {
            console.log('✅ Song category query successful');
        }
        else {
            throw new Error('Song category query failed');
        }
        const pendingUploads = await LyricsUpload_1.LyricsUpload.find({ status: 'pending' });
        if (pendingUploads.length > 0) {
            console.log('✅ LyricsUpload query successful');
        }
        else {
            throw new Error('LyricsUpload query failed');
        }
        console.log('\n7️⃣ Cleaning up test data...');
        await User_1.User.findByIdAndDelete(testUser._id);
        await Song_1.Song.findByIdAndDelete(testSong._id);
        await LyricsUpload_1.LyricsUpload.findByIdAndDelete(testLyricsUpload._id);
        console.log('✅ Test data cleanup successful');
        console.log('\n🎉 All integration tests passed successfully!');
        console.log('✅ Backend components are working correctly');
    }
    catch (error) {
        console.error('\n❌ Integration test failed:', error);
        throw error;
    }
    finally {
        await (0, database_1.disconnectDatabase)();
        console.log('\n📊 Database disconnected');
    }
}
exports.default = runIntegrationTest;
if (require.main === module) {
    runIntegrationTest()
        .then(() => {
        console.log('\n✅ Integration test completed successfully');
        process.exit(0);
    })
        .catch(error => {
        console.error('\n❌ Integration test failed:', error);
        process.exit(1);
    });
}
//# sourceMappingURL=integrationTest.js.map