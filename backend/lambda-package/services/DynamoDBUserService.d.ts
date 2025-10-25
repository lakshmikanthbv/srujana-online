import { APIUser, CreateUserRequest, PaginatedResult, PaginationOptions, UpdateUserRequest } from './DynamoDBModels';
export declare class DynamoDBUserService {
    private tableName;
    createUser(userData: CreateUserRequest): Promise<APIUser>;
    getUser(userId: string): Promise<APIUser | null>;
    getUserWithPassword(userId: string): Promise<(APIUser & {
        password: string;
    }) | null>;
    getUserByEmail(email: string): Promise<APIUser | null>;
    getUserByEmailWithPassword(email: string): Promise<(APIUser & {
        password: string;
    }) | null>;
    updateUser(userId: string, updates: UpdateUserRequest): Promise<APIUser>;
    deleteUser(userId: string): Promise<void>;
    listUsers(options?: PaginationOptions & {
        role?: string;
    }): Promise<PaginatedResult<APIUser>>;
    getUsersByRole(role: string, options?: PaginationOptions): Promise<PaginatedResult<APIUser>>;
    getActiveUsers(options?: PaginationOptions): Promise<PaginatedResult<APIUser>>;
    authenticateUser(email: string, password: string): Promise<APIUser | null>;
    updateLastLogin(userId: string): Promise<void>;
    addToFavorites(userId: string, songId: string): Promise<APIUser>;
    removeFromFavorites(userId: string, songId: string): Promise<APIUser>;
    getFavorites(userId: string): Promise<string[]>;
    makeAdmin(userId: string): Promise<APIUser>;
    removeAdmin(userId: string): Promise<APIUser>;
    isAdmin(userId: string): Promise<boolean>;
    changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void>;
    resetPassword(userId: string, newPassword: string): Promise<void>;
    private hashPassword;
    private comparePassword;
    batchGetUsers(userIds: string[]): Promise<APIUser[]>;
    getUserStats(): Promise<{
        totalUsers: number;
        adminUsers: number;
        studentUsers: number;
        recentUsers: number;
    }>;
}
export declare const dynamoDBUserService: DynamoDBUserService;
export default dynamoDBUserService;
