import {
    APISong,
    APIUser,
    CategoryStats,
    CreateSongRequest,
    CreateUserRequest,
    dateToTimestamp,
    DynamoCategoryItem,
    DynamoSongItem,
    DynamoUserItem,
    generateCategoryGSIKeys,
    generateEmailGSIKeys,
    generateSongId,
    generateUserGSIKeys,
    generateUserId,
    getCurrentTimestamp,
    timestampToDate,
    UpdateSongRequest,
    UpdateUserRequest
} from './DynamoDBModels'

// Re-export utility functions for use in other services
export {
    generateCategoryGSIKeys, generateEmailGSIKeys, generateUserGSIKeys
} from './DynamoDBModels'

// Transform Legacy Song Document to DynamoDB Song Item
export function legacySongToDynamoItem(legacySong: any): DynamoSongItem {
  const now = getCurrentTimestamp()
  const createdAt = legacySong.createdAt ? dateToTimestamp(new Date(legacySong.createdAt)) : now
  const updatedAt = legacySong.updatedAt ? dateToTimestamp(new Date(legacySong.updatedAt)) : now
  const lastUpdatedDate = legacySong.lastUpdatedDate ? dateToTimestamp(new Date(legacySong.lastUpdatedDate)) : updatedAt

  const songId = legacySong._id ? legacySong._id.toString() : generateSongId()
  const categoryGSI = generateCategoryGSIKeys(legacySong.category, createdAt)
  
  const dynamoItem: DynamoSongItem = {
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
  }

  // Add user GSI if uploadedBy is provided
  if (legacySong.uploadedBy) {
    const userGSI = generateUserGSIKeys(legacySong.uploadedBy, createdAt)
    dynamoItem.GSI2PK = userGSI.GSI2PK
    dynamoItem.GSI2SK = userGSI.GSI2SK
  }

  return dynamoItem
}

// Transform Legacy User Document to DynamoDB User Item
export function legacyUserToDynamoItem(legacyUser: any): DynamoUserItem {
  const now = getCurrentTimestamp()
  const createdAt = legacyUser.createdAt ? dateToTimestamp(new Date(legacyUser.createdAt)) : now
  const updatedAt = legacyUser.updatedAt ? dateToTimestamp(new Date(legacyUser.updatedAt)) : now

  const userId = legacyUser._id ? legacyUser._id.toString() : generateUserId()
  const emailGSI = generateEmailGSIKeys(legacyUser.email)

  return {
    PK: userId,
    SK: 'USER',
    name: legacyUser.name,
    email: legacyUser.email.toLowerCase(),
    password: legacyUser.password,
    role: legacyUser.role || 'student',
    favorites: legacyUser.favorites ? legacyUser.favorites.map((id: any) => id.toString()) : [],
    createdAt,
    updatedAt,
    lastLogin: legacyUser.lastLogin ? dateToTimestamp(new Date(legacyUser.lastLogin)) : undefined,
    GSI1PK: emailGSI.GSI1PK,
    GSI1SK: emailGSI.GSI1SK,
  }
}

// Transform DynamoDB Song Item to API Song
export function dynamoItemToAPISong(dynamoItem: DynamoSongItem): APISong {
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
    createdAt: timestampToDate(dynamoItem.createdAt),
    updatedAt: timestampToDate(dynamoItem.updatedAt),
    lastUpdatedDate: timestampToDate(dynamoItem.lastUpdatedDate),
  }
}

// Transform DynamoDB User Item to API User
export function dynamoItemToAPIUser(dynamoItem: DynamoUserItem): APIUser {
  return {
    _id: dynamoItem.PK,
    name: dynamoItem.name,
    email: dynamoItem.email,
    role: dynamoItem.role,
    favorites: dynamoItem.favorites || [],
    createdAt: timestampToDate(dynamoItem.createdAt),
    updatedAt: timestampToDate(dynamoItem.updatedAt),
  }
}

// Transform DynamoDB Category Item to Category Stats
export function dynamoItemToCategoryStats(dynamoItem: DynamoCategoryItem): CategoryStats {
  return {
    category: dynamoItem.SK,
    songCount: dynamoItem.songCount,
    lastUpdated: timestampToDate(dynamoItem.lastUpdated),
    isActive: dynamoItem.isActive,
  }
}

// Transform Create Song Request to DynamoDB Song Item
export function createSongRequestToDynamoItem(
  request: CreateSongRequest,
  uploadedBy?: string
): DynamoSongItem {
  const now = getCurrentTimestamp()
  const songId = generateSongId()
  const categoryGSI = generateCategoryGSIKeys(request.category, now)

  const dynamoItem: DynamoSongItem = {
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
  }

  // Add user GSI if uploadedBy is provided
  if (uploadedBy || request.uploadedBy) {
    const userId = uploadedBy || request.uploadedBy!
    const userGSI = generateUserGSIKeys(userId, now)
    dynamoItem.GSI2PK = userGSI.GSI2PK
    dynamoItem.GSI2SK = userGSI.GSI2SK
  }

  return dynamoItem
}

// Transform Create User Request to DynamoDB User Item
export function createUserRequestToDynamoItem(request: CreateUserRequest): DynamoUserItem {
  const now = getCurrentTimestamp()
  const userId = generateUserId()
  const emailGSI = generateEmailGSIKeys(request.email)

  return {
    PK: userId,
    SK: 'USER',
    name: request.name,
    email: request.email.toLowerCase(),
    password: request.password, // Should be hashed before calling this function
    role: request.role || 'student',
    favorites: [],
    createdAt: now,
    updatedAt: now,
    GSI1PK: emailGSI.GSI1PK,
    GSI1SK: emailGSI.GSI1SK,
  }
}

// Create Update Expression for Song
export function createSongUpdateExpression(
  updates: UpdateSongRequest,
  uploadedBy?: string
): {
  UpdateExpression: string
  ExpressionAttributeNames: Record<string, string>
  ExpressionAttributeValues: Record<string, any>
} {
  const updateExpressions: string[] = []
  const attributeNames: Record<string, string> = {}
  const attributeValues: Record<string, any> = {}
  let counter = 0

  const addUpdate = (field: string, value: any, dbField?: string) => {
    if (value !== undefined) {
      const attrName = `#attr${counter}`
      const attrValue = `:val${counter}`
      
      attributeNames[attrName] = dbField || field
      attributeValues[attrValue] = value
      updateExpressions.push(`${attrName} = ${attrValue}`)
      counter++
    }
  }

  // Update basic fields
  addUpdate('title', updates.title)
  addUpdate('titleKannada', updates.titleKannada)
  addUpdate('category', updates.category)
  addUpdate('description', updates.description)
  addUpdate('tags', updates.tags)
  addUpdate('songFileUrl', updates.songFileUrl)
  addUpdate('youtubeUrl', updates.youtubeUrl)
  addUpdate('lyricsFileUrl', updates.lyricsFileUrl)
  addUpdate('thumbnailUrl', updates.thumbnailUrl)
  addUpdate('songFileMetadata', updates.songFileMetadata)
  addUpdate('lyricsFileMetadata', updates.lyricsFileMetadata)
  addUpdate('thumbnailFileMetadata', updates.thumbnailFileMetadata)
  addUpdate('youtubeMetadata', updates.youtubeMetadata)
  addUpdate('lyrics', updates.lyrics)
  addUpdate('lyricsImages', updates.lyricsImages)
  addUpdate('status', updates.status)
  addUpdate('isActive', updates.isActive)

  // Always update timestamps
  const now = getCurrentTimestamp()
  addUpdate('updatedAt', now)
  addUpdate('lastUpdatedDate', now)

  // Update GSI keys if category changed
  if (updates.category) {
    const categoryGSI = generateCategoryGSIKeys(updates.category, now)
    addUpdate('GSI1PK', categoryGSI.GSI1PK)
    addUpdate('GSI1SK', categoryGSI.GSI1SK)
  }

  // Update user GSI if uploadedBy changed
  if (uploadedBy) {
    const userGSI = generateUserGSIKeys(uploadedBy, now)
    addUpdate('GSI2PK', userGSI.GSI2PK)
    addUpdate('GSI2SK', userGSI.GSI2SK)
  }

  return {
    UpdateExpression: `SET ${updateExpressions.join(', ')}`,
    ExpressionAttributeNames: attributeNames,
    ExpressionAttributeValues: attributeValues,
  }
}

// Create Update Expression for User
export function createUserUpdateExpression(updates: UpdateUserRequest): {
  UpdateExpression: string
  ExpressionAttributeNames: Record<string, string>
  ExpressionAttributeValues: Record<string, any>
} {
  const updateExpressions: string[] = []
  const attributeNames: Record<string, string> = {}
  const attributeValues: Record<string, any> = {}
  let counter = 0

  const addUpdate = (field: string, value: any, dbField?: string) => {
    if (value !== undefined) {
      const attrName = `#attr${counter}`
      const attrValue = `:val${counter}`
      
      attributeNames[attrName] = dbField || field
      attributeValues[attrValue] = value
      updateExpressions.push(`${attrName} = ${attrValue}`)
      counter++
    }
  }

  // Update basic fields
  addUpdate('name', updates.name)
  addUpdate('password', updates.password) // Should be hashed before calling this function
  addUpdate('role', updates.role)
  addUpdate('favorites', updates.favorites)

  // Always update timestamp
  const now = getCurrentTimestamp()
  addUpdate('updatedAt', now)

  // Update email GSI if email changed
  if (updates.email) {
    const emailGSI = generateEmailGSIKeys(updates.email)
    addUpdate('email', updates.email.toLowerCase())
    addUpdate('GSI1PK', emailGSI.GSI1PK)
    addUpdate('GSI1SK', emailGSI.GSI1SK)
  }

  return {
    UpdateExpression: `SET ${updateExpressions.join(', ')}`,
    ExpressionAttributeNames: attributeNames,
    ExpressionAttributeValues: attributeValues,
  }
}

// Create Category Item
export function createCategoryItem(categoryName: string, songCount: number = 0): DynamoCategoryItem {
  return {
    PK: 'CATEGORY',
    SK: categoryName,
    songCount,
    lastUpdated: getCurrentTimestamp(),
    isActive: true,
  }
}

// Update Category Count Expression
export function createCategoryUpdateExpression(delta: number): {
  UpdateExpression: string
  ExpressionAttributeNames: Record<string, string>
  ExpressionAttributeValues: Record<string, any>
} {
  return {
    UpdateExpression: 'ADD #songCount :delta SET #lastUpdated = :timestamp',
    ExpressionAttributeNames: {
      '#songCount': 'songCount',
      '#lastUpdated': 'lastUpdated',
    },
    ExpressionAttributeValues: {
      ':delta': delta,
      ':timestamp': getCurrentTimestamp(),
    },
  }
}

// Filter Expression Builders
export function buildSongFilterExpression(options: {
  isActive?: boolean
  status?: string
  category?: string
}): {
  FilterExpression?: string
  ExpressionAttributeNames?: Record<string, string>
  ExpressionAttributeValues?: Record<string, any>
} {
  const conditions: string[] = []
  const attributeNames: Record<string, string> = {}
  const attributeValues: Record<string, any> = {}
  let counter = 0

  if (options.isActive !== undefined) {
    const attrName = `#attr${counter}`
    const attrValue = `:val${counter}`
    attributeNames[attrName] = 'isActive'
    attributeValues[attrValue] = options.isActive
    conditions.push(`${attrName} = ${attrValue}`)
    counter++
  }

  if (options.status) {
    const attrName = `#attr${counter}`
    const attrValue = `:val${counter}`
    attributeNames[attrName] = 'status'
    attributeValues[attrValue] = options.status
    conditions.push(`${attrName} = ${attrValue}`)
    counter++
  }

  if (options.category) {
    const attrName = `#attr${counter}`
    const attrValue = `:val${counter}`
    attributeNames[attrName] = 'category'
    attributeValues[attrValue] = options.category
    conditions.push(`${attrName} = ${attrValue}`)
    counter++
  }

  if (conditions.length === 0) {
    return {}
  }

  return {
    FilterExpression: conditions.join(' AND '),
    ExpressionAttributeNames: attributeNames,
    ExpressionAttributeValues: attributeValues,
  }
}

// Search Filter Expression Builder
export function buildSearchFilterExpression(searchTerm: string, options: {
  category?: string
  status?: string
  isActive?: boolean
}): {
  FilterExpression: string
  ExpressionAttributeNames: Record<string, string>
  ExpressionAttributeValues: Record<string, any>
} {
  const conditions: string[] = []
  const attributeNames: Record<string, string> = {}
  const attributeValues: Record<string, any> = {}
  let counter = 0

  // Normalize search term for case-insensitive search
  const normalizedSearchTerm = searchTerm.toLowerCase().trim()
  
  // Search conditions (title, titleKannada, description, tags)
  const searchConditions: string[] = []
  
  // Search in title (case-insensitive)
  const titleAttrName = `#attr${counter}`
  const titleAttrValue = `:val${counter}`
  attributeNames[titleAttrName] = 'title'
  attributeValues[titleAttrValue] = normalizedSearchTerm
  searchConditions.push(`contains(${titleAttrName}, ${titleAttrValue})`)
  counter++

  // Search in titleKannada if exists (case-insensitive)
  const titleKannadaAttrName = `#attr${counter}`
  const titleKannadaAttrValue = `:val${counter}`
  attributeNames[titleKannadaAttrName] = 'titleKannada'
  attributeValues[titleKannadaAttrValue] = normalizedSearchTerm
  searchConditions.push(`contains(${titleKannadaAttrName}, ${titleKannadaAttrValue})`)
  counter++

  // Search in description if exists (case-insensitive)
  const descAttrName = `#attr${counter}`
  const descAttrValue = `:val${counter}`
  attributeNames[descAttrName] = 'description'
  attributeValues[descAttrValue] = normalizedSearchTerm
  searchConditions.push(`contains(${descAttrName}, ${descAttrValue})`)
  counter++

  // Search in tags array (case-insensitive)
  const tagsAttrName = `#attr${counter}`
  const tagsAttrValue = `:val${counter}`
  attributeNames[tagsAttrName] = 'tags'
  attributeValues[tagsAttrValue] = normalizedSearchTerm
  searchConditions.push(`contains(${tagsAttrName}, ${tagsAttrValue})`)
  counter++

  conditions.push(`(${searchConditions.join(' OR ')})`)

  // Additional filters
  if (options.isActive !== undefined) {
    const attrName = `#attr${counter}`
    const attrValue = `:val${counter}`
    attributeNames[attrName] = 'isActive'
    attributeValues[attrValue] = options.isActive
    conditions.push(`${attrName} = ${attrValue}`)
    counter++
  }

  if (options.status) {
    const attrName = `#attr${counter}`
    const attrValue = `:val${counter}`
    attributeNames[attrName] = 'status'
    attributeValues[attrValue] = options.status
    conditions.push(`${attrName} = ${attrValue}`)
    counter++
  }

  if (options.category) {
    const attrName = `#attr${counter}`
    const attrValue = `:val${counter}`
    attributeNames[attrName] = 'category'
    attributeValues[attrValue] = options.category
    conditions.push(`${attrName} = ${attrValue}`)
    counter++
  }

  return {
    FilterExpression: conditions.join(' AND '),
    ExpressionAttributeNames: attributeNames,
    ExpressionAttributeValues: attributeValues,
  }
}