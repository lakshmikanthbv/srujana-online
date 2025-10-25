// Export all services
export { FileUploadService, fileUploadService } from './FileUploadService'
export { YouTubeService, youTubeService } from './YouTubeService'

// Export DynamoDB services
export { dynamoDBSearchService } from './DynamoDBSearchService'
export {
    checkDynamoDBHealth, connectDynamoDB,
    disconnectDynamoDB, dynamoDBConnection, getDynamoDBClient,
    getDynamoDBDocumentClient, getDynamoDBStatus
} from './DynamoDBService'
export { dynamoDBSongService } from './DynamoDBSongService'
export { dynamoDBUserService } from './DynamoDBUserService'

// Export types
export type {
    FileMetadata,
    FileType,
    UploadProgress,
    UploadResult,
    ValidationResult
} from './FileUploadService'

export type { YouTubeMetadata, YouTubeValidationResult } from './YouTubeService'

// Export DynamoDB types
export type {
    APISong,
    APIUser, CategoryStats, CreateSongRequest,
    CreateUserRequest, DynamoCategoryItem, DynamoSongItem,
    DynamoUserItem, ListSongsOptions, PaginatedResult, SearchQuery, SongCategory,
    SongStatus, UpdateSongRequest,
    UpdateUserRequest, UserRole
} from './DynamoDBModels'

export type {
    DynamoDBConnectionOptions, DynamoDBError, DynamoDBMetrics
} from './DynamoDBService'

export type {
    AdvancedSearchOptions,
    SearchStats
} from './DynamoDBSearchService'

