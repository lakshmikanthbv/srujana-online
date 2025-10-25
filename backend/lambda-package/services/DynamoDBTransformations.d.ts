import { APISong, APIUser, CategoryStats, CreateSongRequest, CreateUserRequest, DynamoCategoryItem, DynamoSongItem, DynamoUserItem, UpdateSongRequest, UpdateUserRequest } from './DynamoDBModels';
export { generateCategoryGSIKeys, generateEmailGSIKeys, generateUserGSIKeys } from './DynamoDBModels';
export declare function legacySongToDynamoItem(legacySong: any): DynamoSongItem;
export declare function legacyUserToDynamoItem(legacyUser: any): DynamoUserItem;
export declare function dynamoItemToAPISong(dynamoItem: DynamoSongItem): APISong;
export declare function dynamoItemToAPIUser(dynamoItem: DynamoUserItem): APIUser;
export declare function dynamoItemToCategoryStats(dynamoItem: DynamoCategoryItem): CategoryStats;
export declare function createSongRequestToDynamoItem(request: CreateSongRequest, uploadedBy?: string): DynamoSongItem;
export declare function createUserRequestToDynamoItem(request: CreateUserRequest): DynamoUserItem;
export declare function createSongUpdateExpression(updates: UpdateSongRequest, uploadedBy?: string): {
    UpdateExpression: string;
    ExpressionAttributeNames: Record<string, string>;
    ExpressionAttributeValues: Record<string, any>;
};
export declare function createUserUpdateExpression(updates: UpdateUserRequest): {
    UpdateExpression: string;
    ExpressionAttributeNames: Record<string, string>;
    ExpressionAttributeValues: Record<string, any>;
};
export declare function createCategoryItem(categoryName: string, songCount?: number): DynamoCategoryItem;
export declare function createCategoryUpdateExpression(delta: number): {
    UpdateExpression: string;
    ExpressionAttributeNames: Record<string, string>;
    ExpressionAttributeValues: Record<string, any>;
};
export declare function buildSongFilterExpression(options: {
    isActive?: boolean;
    status?: string;
    category?: string;
}): {
    FilterExpression?: string;
    ExpressionAttributeNames?: Record<string, string>;
    ExpressionAttributeValues?: Record<string, any>;
};
export declare function buildSearchFilterExpression(searchTerm: string, options: {
    category?: string;
    status?: string;
    isActive?: boolean;
}): {
    FilterExpression: string;
    ExpressionAttributeNames: Record<string, string>;
    ExpressionAttributeValues: Record<string, any>;
};
