"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCollectionName = getCollectionName;
exports.getCollectionNames = getCollectionNames;
exports.isUsingTestCollections = isUsingTestCollections;
exports.getTestCollectionNames = getTestCollectionNames;
exports.getProductionCollectionNames = getProductionCollectionNames;
exports.cleanupTestCollections = cleanupTestCollections;
exports.listTestCollections = listTestCollections;
exports.validateCollectionNaming = validateCollectionNaming;
function getCollectionName(baseCollectionName) {
    const isTestEnvironment = process.env.NODE_ENV === 'test';
    return isTestEnvironment ? `Test_${baseCollectionName}` : baseCollectionName;
}
function getCollectionNames() {
    return {
        users: getCollectionName('users'),
        songs: getCollectionName('songs'),
        lyricsUploads: getCollectionName('lyricsUploads'),
    };
}
function isUsingTestCollections() {
    return process.env.NODE_ENV === 'test';
}
function getTestCollectionNames() {
    return {
        users: 'Test_users',
        songs: 'Test_songs',
        lyricsUploads: 'Test_lyricsUploads',
    };
}
function getProductionCollectionNames() {
    return {
        users: 'users',
        songs: 'songs',
        lyricsUploads: 'lyricsUploads',
    };
}
async function cleanupTestCollections(connection) {
    if (!isUsingTestCollections()) {
        console.warn('⚠️ Not in test environment, skipping test collection cleanup');
        return;
    }
    const testCollections = getTestCollectionNames();
    try {
        for (const collectionName of Object.values(testCollections)) {
            try {
                await connection.db.collection(collectionName).drop();
                console.log(`✅ Dropped test collection: ${collectionName}`);
            }
            catch (error) {
                if (error.code !== 26) {
                    console.error(`❌ Error dropping collection ${collectionName}:`, error);
                }
            }
        }
    }
    catch (error) {
        console.error('❌ Error during test collection cleanup:', error);
        throw error;
    }
}
async function listTestCollections(connection) {
    try {
        const collections = await connection.db.listCollections().toArray();
        return collections
            .map((col) => col.name)
            .filter((name) => name.startsWith('Test_'));
    }
    catch (error) {
        console.error('❌ Error listing test collections:', error);
        return [];
    }
}
function validateCollectionNaming() {
    const warnings = [];
    const environment = process.env.NODE_ENV || 'development';
    const usingTestCollections = isUsingTestCollections();
    const collectionNames = getCollectionNames();
    if (usingTestCollections && environment !== 'test') {
        warnings.push(`Using test collections in ${environment} environment`);
    }
    if (!usingTestCollections && environment === 'test') {
        warnings.push('Using production collections in test environment - this is dangerous!');
    }
    return {
        isValid: true,
        environment,
        usingTestCollections,
        collectionNames,
        warnings,
    };
}
//# sourceMappingURL=collectionNaming.js.map