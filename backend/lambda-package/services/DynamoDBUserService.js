"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBUserService = exports.DynamoDBUserService = void 0;
const bcrypt = __importStar(require("bcryptjs"));
const DynamoDBModels_1 = require("./DynamoDBModels");
const DynamoDBTransformations_1 = require("./DynamoDBTransformations");
const DynamoDBService_1 = require("./DynamoDBService");
class DynamoDBUserService {
    constructor() {
        this.tableName = DynamoDBModels_1.TABLE_NAMES.USERS;
    }
    async createUser(userData) {
        const validation = (0, DynamoDBModels_1.validateUserData)(userData);
        if (!validation.isValid) {
            throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
        }
        try {
            const existingUser = await this.getUserByEmail(userData.email);
            if (existingUser) {
                throw new Error('User with this email already exists');
            }
            const hashedPassword = await this.hashPassword(userData.password);
            const userDataWithHashedPassword = {
                ...userData,
                password: hashedPassword,
            };
            const dynamoItem = (0, DynamoDBTransformations_1.createUserRequestToDynamoItem)(userDataWithHashedPassword);
            await DynamoDBService_1.dynamoDBConnection.put({
                TableName: this.tableName,
                Item: dynamoItem,
                ConditionExpression: 'attribute_not_exists(PK)',
            });
            return (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(dynamoItem);
        }
        catch (error) {
            if (error.name === 'ConditionalCheckFailedException') {
                throw new Error('User with this ID already exists');
            }
            if (error.message.includes('email already exists')) {
                throw error;
            }
            throw new Error(`Failed to create user: ${error.message}`);
        }
    }
    async getUser(userId) {
        try {
            const result = await DynamoDBService_1.dynamoDBConnection.get({
                TableName: this.tableName,
                Key: {
                    PK: userId,
                    SK: 'USER',
                },
            });
            if (!result.Item) {
                return null;
            }
            return (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(result.Item);
        }
        catch (error) {
            throw new Error(`Failed to get user: ${error.message}`);
        }
    }
    async getUserWithPassword(userId) {
        try {
            const result = await DynamoDBService_1.dynamoDBConnection.get({
                TableName: this.tableName,
                Key: {
                    PK: userId,
                    SK: 'USER',
                },
            });
            if (!result.Item) {
                return null;
            }
            const dynamoItem = result.Item;
            const apiUser = (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(dynamoItem);
            return {
                ...apiUser,
                password: dynamoItem.password,
            };
        }
        catch (error) {
            throw new Error(`Failed to get user with password: ${error.message}`);
        }
    }
    async getUserByEmail(email) {
        if (!(0, DynamoDBModels_1.validateEmail)(email)) {
            throw new Error('Invalid email format');
        }
        try {
            const emailGSI = (0, DynamoDBTransformations_1.generateEmailGSIKeys)(email);
            const result = await DynamoDBService_1.dynamoDBConnection.query({
                TableName: this.tableName,
                IndexName: 'GSI1-EmailIndex',
                KeyConditionExpression: 'GSI1PK = :emailPK AND GSI1SK = :emailSK',
                ExpressionAttributeValues: {
                    ':emailPK': emailGSI.GSI1PK,
                    ':emailSK': emailGSI.GSI1SK,
                },
                Limit: 1,
            });
            if (!result.Items || result.Items.length === 0) {
                return null;
            }
            return (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(result.Items[0]);
        }
        catch (error) {
            throw new Error(`Failed to get user by email: ${error.message}`);
        }
    }
    async getUserByEmailWithPassword(email) {
        if (!(0, DynamoDBModels_1.validateEmail)(email)) {
            throw new Error('Invalid email format');
        }
        try {
            const emailGSI = (0, DynamoDBTransformations_1.generateEmailGSIKeys)(email);
            const result = await DynamoDBService_1.dynamoDBConnection.query({
                TableName: this.tableName,
                IndexName: 'GSI1-EmailIndex',
                KeyConditionExpression: 'GSI1PK = :emailPK AND GSI1SK = :emailSK',
                ExpressionAttributeValues: {
                    ':emailPK': emailGSI.GSI1PK,
                    ':emailSK': emailGSI.GSI1SK,
                },
                Limit: 1,
            });
            if (!result.Items || result.Items.length === 0) {
                return null;
            }
            const dynamoItem = result.Items[0];
            const apiUser = (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(dynamoItem);
            return {
                ...apiUser,
                password: dynamoItem.password,
            };
        }
        catch (error) {
            throw new Error(`Failed to get user by email with password: ${error.message}`);
        }
    }
    async updateUser(userId, updates) {
        try {
            const currentUser = await this.getUser(userId);
            if (!currentUser) {
                throw new Error('User not found');
            }
            if (updates.email && !(0, DynamoDBModels_1.validateEmail)(updates.email)) {
                throw new Error('Invalid email format');
            }
            if (updates.role && !(0, DynamoDBModels_1.validateUserRole)(updates.role)) {
                throw new Error('Invalid user role');
            }
            if (updates.email && updates.email !== currentUser.email) {
                const existingUser = await this.getUserByEmail(updates.email);
                if (existingUser && existingUser._id !== userId) {
                    throw new Error('User with this email already exists');
                }
            }
            const updatesWithHashedPassword = { ...updates };
            if (updates.password) {
                updatesWithHashedPassword.password = await this.hashPassword(updates.password);
            }
            const updateExpression = (0, DynamoDBTransformations_1.createUserUpdateExpression)(updatesWithHashedPassword);
            const result = await DynamoDBService_1.dynamoDBConnection.update({
                TableName: this.tableName,
                Key: {
                    PK: userId,
                    SK: 'USER',
                },
                ...updateExpression,
                ReturnValues: 'ALL_NEW',
            });
            return (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(result.Attributes);
        }
        catch (error) {
            if (error.message.includes('email already exists') || error.message.includes('User not found')) {
                throw error;
            }
            throw new Error(`Failed to update user: ${error.message}`);
        }
    }
    async deleteUser(userId) {
        try {
            await DynamoDBService_1.dynamoDBConnection.delete({
                TableName: this.tableName,
                Key: {
                    PK: userId,
                    SK: 'USER',
                },
                ConditionExpression: 'attribute_exists(PK)',
            });
        }
        catch (error) {
            if (error.name === 'ConditionalCheckFailedException') {
                throw new Error('User not found');
            }
            throw new Error(`Failed to delete user: ${error.message}`);
        }
    }
    async listUsers(options = {}) {
        const { limit = 20, exclusiveStartKey, role } = options;
        try {
            let filterExpression = undefined;
            let expressionAttributeNames = undefined;
            let expressionAttributeValues = undefined;
            if (role) {
                if (!(0, DynamoDBModels_1.validateUserRole)(role)) {
                    throw new Error('Invalid user role');
                }
                filterExpression = '#role = :role';
                expressionAttributeNames = { '#role': 'role' };
                expressionAttributeValues = { ':role': role };
            }
            const result = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: this.tableName,
                FilterExpression: filterExpression,
                ExpressionAttributeNames: expressionAttributeNames,
                ExpressionAttributeValues: expressionAttributeValues,
                Limit: limit,
                ExclusiveStartKey: exclusiveStartKey,
            });
            const users = result.Items?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(item)) || [];
            return {
                items: users,
                lastEvaluatedKey: result.LastEvaluatedKey,
                hasMore: !!result.LastEvaluatedKey,
                totalCount: result.Count,
            };
        }
        catch (error) {
            throw new Error(`Failed to list users: ${error.message}`);
        }
    }
    async getUsersByRole(role, options = {}) {
        return this.listUsers({ ...options, role });
    }
    async getActiveUsers(options = {}) {
        return this.listUsers({ ...options, role: 'student' });
    }
    async authenticateUser(email, password) {
        try {
            const userWithPassword = await this.getUserByEmailWithPassword(email);
            if (!userWithPassword) {
                return null;
            }
            const isPasswordValid = await this.comparePassword(password, userWithPassword.password);
            if (!isPasswordValid) {
                return null;
            }
            await this.updateLastLogin(userWithPassword._id);
            const { password: _password, ...userWithoutPassword } = userWithPassword;
            return userWithoutPassword;
        }
        catch (error) {
            throw new Error(`Authentication failed: ${error.message}`);
        }
    }
    async updateLastLogin(userId) {
        try {
            await DynamoDBService_1.dynamoDBConnection.update({
                TableName: this.tableName,
                Key: {
                    PK: userId,
                    SK: 'USER',
                },
                UpdateExpression: 'SET lastLogin = :timestamp',
                ExpressionAttributeValues: {
                    ':timestamp': (0, DynamoDBModels_1.getCurrentTimestamp)(),
                },
            });
        }
        catch (error) {
            console.error(`Failed to update last login for user ${userId}:`, error);
        }
    }
    async addToFavorites(userId, songId) {
        try {
            const user = await this.getUser(userId);
            if (!user) {
                throw new Error('User not found');
            }
            if (user.favorites.includes(songId)) {
                return user;
            }
            const updatedFavorites = [...user.favorites, songId];
            return await this.updateUser(userId, { favorites: updatedFavorites });
        }
        catch (error) {
            throw new Error(`Failed to add to favorites: ${error.message}`);
        }
    }
    async removeFromFavorites(userId, songId) {
        try {
            const user = await this.getUser(userId);
            if (!user) {
                throw new Error('User not found');
            }
            const updatedFavorites = user.favorites.filter(id => id !== songId);
            return await this.updateUser(userId, { favorites: updatedFavorites });
        }
        catch (error) {
            throw new Error(`Failed to remove from favorites: ${error.message}`);
        }
    }
    async getFavorites(userId) {
        try {
            const user = await this.getUser(userId);
            if (!user) {
                throw new Error('User not found');
            }
            return user.favorites;
        }
        catch (error) {
            throw new Error(`Failed to get favorites: ${error.message}`);
        }
    }
    async makeAdmin(userId) {
        return await this.updateUser(userId, { role: 'admin' });
    }
    async removeAdmin(userId) {
        return await this.updateUser(userId, { role: 'student' });
    }
    async isAdmin(userId) {
        try {
            const user = await this.getUser(userId);
            return user?.role === 'admin' || false;
        }
        catch (error) {
            return false;
        }
    }
    async changePassword(userId, currentPassword, newPassword) {
        try {
            const userWithPassword = await this.getUserWithPassword(userId);
            if (!userWithPassword) {
                throw new Error('User not found');
            }
            const isCurrentPasswordValid = await this.comparePassword(currentPassword, userWithPassword.password);
            if (!isCurrentPasswordValid) {
                throw new Error('Current password is incorrect');
            }
            if (newPassword.length < 6) {
                throw new Error('New password must be at least 6 characters long');
            }
            await this.updateUser(userId, { password: newPassword });
        }
        catch (error) {
            throw new Error(`Failed to change password: ${error.message}`);
        }
    }
    async resetPassword(userId, newPassword) {
        try {
            if (newPassword.length < 6) {
                throw new Error('New password must be at least 6 characters long');
            }
            await this.updateUser(userId, { password: newPassword });
        }
        catch (error) {
            throw new Error(`Failed to reset password: ${error.message}`);
        }
    }
    async hashPassword(password) {
        try {
            const saltRounds = 12;
            return await bcrypt.hash(password, saltRounds);
        }
        catch (error) {
            throw new Error('Password hashing failed');
        }
    }
    async comparePassword(candidatePassword, hashedPassword) {
        try {
            return await bcrypt.compare(candidatePassword, hashedPassword);
        }
        catch (error) {
            throw new Error('Password comparison failed');
        }
    }
    async batchGetUsers(userIds) {
        if (userIds.length === 0) {
            return [];
        }
        try {
            const batches = [];
            for (let i = 0; i < userIds.length; i += 100) {
                batches.push(userIds.slice(i, i + 100));
            }
            const allUsers = [];
            for (const batch of batches) {
                const keys = batch.map(id => ({ PK: id, SK: 'USER' }));
                const result = await DynamoDBService_1.dynamoDBConnection.batchGet({
                    RequestItems: {
                        [this.tableName]: {
                            Keys: keys,
                        },
                    },
                });
                const users = result.Responses?.[this.tableName]?.map((item) => (0, DynamoDBTransformations_1.dynamoItemToAPIUser)(item)) || [];
                allUsers.push(...users);
            }
            return allUsers;
        }
        catch (error) {
            throw new Error(`Failed to batch get users: ${error.message}`);
        }
    }
    async getUserStats() {
        try {
            const allUsersResult = await DynamoDBService_1.dynamoDBConnection.scan({
                TableName: this.tableName,
                ProjectionExpression: '#role, createdAt',
                ExpressionAttributeNames: {
                    '#role': 'role',
                },
            });
            const users = allUsersResult.Items || [];
            const thirtyDaysAgo = (0, DynamoDBModels_1.getCurrentTimestamp)() - (30 * 24 * 60 * 60);
            const stats = {
                totalUsers: users.length,
                adminUsers: users.filter((user) => user.role === 'admin').length,
                studentUsers: users.filter((user) => user.role === 'student').length,
                recentUsers: users.filter((user) => user.createdAt > thirtyDaysAgo).length,
            };
            return stats;
        }
        catch (error) {
            throw new Error(`Failed to get user stats: ${error.message}`);
        }
    }
}
exports.DynamoDBUserService = DynamoDBUserService;
exports.dynamoDBUserService = new DynamoDBUserService();
exports.default = exports.dynamoDBUserService;
//# sourceMappingURL=DynamoDBUserService.js.map