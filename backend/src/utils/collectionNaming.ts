/**
 * Collection Naming Utility
 * Handles dynamic collection naming for test environments
 */

export interface CollectionConfig {
  baseCollectionName: string
  useTestPrefix?: boolean
}

/**
 * Get collection name with appropriate prefix for test environment
 */
export function getCollectionName(baseCollectionName: string): string {
  const isTestEnvironment = process.env.NODE_ENV === 'test'
  return isTestEnvironment ? `Test_${baseCollectionName}` : baseCollectionName
}

/**
 * Get all collection names for the application
 */
export function getCollectionNames() {
  return {
    users: getCollectionName('users'),
    songs: getCollectionName('songs'),
    lyricsUploads: getCollectionName('lyricsUploads'),
  }
}

/**
 * Check if current environment is using test collections
 */
export function isUsingTestCollections(): boolean {
  return process.env.NODE_ENV === 'test'
}

/**
 * Get test collection names (always with Test_ prefix)
 */
export function getTestCollectionNames() {
  return {
    users: 'Test_users',
    songs: 'Test_songs',
    lyricsUploads: 'Test_lyricsUploads',
  }
}

/**
 * Get production collection names (never with Test_ prefix)
 */
export function getProductionCollectionNames() {
  return {
    users: 'users',
    songs: 'songs',
    lyricsUploads: 'lyricsUploads',
  }
}

/**
 * Clean up test collections
 */
export async function cleanupTestCollections(connection: any): Promise<void> {
  if (!isUsingTestCollections()) {
    console.warn('⚠️ Not in test environment, skipping test collection cleanup')
    return
  }

  const testCollections = getTestCollectionNames()

  try {
    for (const collectionName of Object.values(testCollections)) {
      try {
        await connection.db.collection(collectionName).drop()
        console.log(`✅ Dropped test collection: ${collectionName}`)
      } catch (error: any) {
        // Ignore "collection not found" errors
        if (error.code !== 26) {
          console.error(
            `❌ Error dropping collection ${collectionName}:`,
            error
          )
        }
      }
    }
  } catch (error) {
    console.error('❌ Error during test collection cleanup:', error)
    throw error
  }
}

/**
 * List all test collections in the database
 */
export async function listTestCollections(connection: any): Promise<string[]> {
  try {
    const collections = await connection.db.listCollections().toArray()
    return collections
      .map((col: any) => col.name)
      .filter((name: string) => name.startsWith('Test_'))
  } catch (error) {
    console.error('❌ Error listing test collections:', error)
    return []
  }
}

/**
 * Validate collection naming configuration
 */
export function validateCollectionNaming(): {
  isValid: boolean
  environment: string
  usingTestCollections: boolean
  collectionNames: Record<string, string>
  warnings: string[]
} {
  const warnings: string[] = []
  const environment = process.env.NODE_ENV || 'development'
  const usingTestCollections = isUsingTestCollections()
  const collectionNames = getCollectionNames()

  // Warn if test collections are being used in non-test environment
  if (usingTestCollections && environment !== 'test') {
    warnings.push(`Using test collections in ${environment} environment`)
  }

  // Warn if production collections are being used in test environment
  if (!usingTestCollections && environment === 'test') {
    warnings.push(
      'Using production collections in test environment - this is dangerous!'
    )
  }

  return {
    isValid: true,
    environment,
    usingTestCollections,
    collectionNames,
    warnings,
  }
}
