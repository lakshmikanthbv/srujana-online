import * as bcrypt from 'bcryptjs'
import {
    APIUser,
    CreateUserRequest,
    DynamoUserItem,
    getCurrentTimestamp,
    PaginatedResult,
    PaginationOptions,
    TABLE_NAMES,
    UpdateUserRequest,
    validateEmail,
    validateUserData,
    validateUserRole
} from './DynamoDBModels'

import {
    createUserRequestToDynamoItem,
    createUserUpdateExpression,
    dynamoItemToAPIUser,
    generateEmailGSIKeys,
} from './DynamoDBTransformations'

import { dynamoDBConnection } from './DynamoDBService'

export class DynamoDBUserService {
  private tableName = TABLE_NAMES.USERS

  // Create a new user
  async createUser(userData: CreateUserRequest): Promise<APIUser> {
    // Validate user data
    const validation = validateUserData(userData)
    if (!validation.isValid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`)
    }

    try {
      // Check if user with email already exists
      const existingUser = await this.getUserByEmail(userData.email)
      if (existingUser) {
        throw new Error('User with this email already exists')
      }

      // Hash password
      const hashedPassword = await this.hashPassword(userData.password)
      const userDataWithHashedPassword = {
        ...userData,
        password: hashedPassword,
      }

      // Transform request to DynamoDB item
      const dynamoItem = createUserRequestToDynamoItem(userDataWithHashedPassword)

      // Put item in DynamoDB
      await dynamoDBConnection.put({
        TableName: this.tableName,
        Item: dynamoItem,
        ConditionExpression: 'attribute_not_exists(PK)', // Prevent overwriting existing users
      })

      // Transform back to API format and return (without password)
      return dynamoItemToAPIUser(dynamoItem)
    } catch (error: any) {
      if (error.name === 'ConditionalCheckFailedException') {
        throw new Error('User with this ID already exists')
      }
      if (error.message.includes('email already exists')) {
        throw error
      }
      throw new Error(`Failed to create user: ${error.message}`)
    }
  }

  // Get a user by ID
  async getUser(userId: string): Promise<APIUser | null> {
    try {
      const result = await dynamoDBConnection.get({
        TableName: this.tableName,
        Key: {
          PK: userId,
          SK: 'USER',
        },
      })

      if (!result.Item) {
        return null
      }

      return dynamoItemToAPIUser(result.Item as DynamoUserItem)
    } catch (error: any) {
      throw new Error(`Failed to get user: ${error.message}`)
    }
  }

  // Get a user by ID with password (for authentication)
  async getUserWithPassword(userId: string): Promise<(APIUser & { password: string }) | null> {
    try {
      const result = await dynamoDBConnection.get({
        TableName: this.tableName,
        Key: {
          PK: userId,
          SK: 'USER',
        },
      })

      if (!result.Item) {
        return null
      }

      const dynamoItem = result.Item as DynamoUserItem
      const apiUser = dynamoItemToAPIUser(dynamoItem)
      
      return {
        ...apiUser,
        password: dynamoItem.password,
      }
    } catch (error: any) {
      throw new Error(`Failed to get user with password: ${error.message}`)
    }
  }

  // Get a user by email using GSI
  async getUserByEmail(email: string): Promise<APIUser | null> {
    if (!validateEmail(email)) {
      throw new Error('Invalid email format')
    }

    try {
      const emailGSI = generateEmailGSIKeys(email)
      
      const result = await dynamoDBConnection.query({
        TableName: this.tableName,
        IndexName: 'GSI1-EmailIndex',
        KeyConditionExpression: 'GSI1PK = :emailPK AND GSI1SK = :emailSK',
        ExpressionAttributeValues: {
          ':emailPK': emailGSI.GSI1PK,
          ':emailSK': emailGSI.GSI1SK,
        },
        Limit: 1,
      })

      if (!result.Items || result.Items.length === 0) {
        return null
      }

      return dynamoItemToAPIUser(result.Items[0] as DynamoUserItem)
    } catch (error: any) {
      throw new Error(`Failed to get user by email: ${error.message}`)
    }
  }

  // Get a user by email with password (for authentication)
  async getUserByEmailWithPassword(email: string): Promise<(APIUser & { password: string }) | null> {
    if (!validateEmail(email)) {
      throw new Error('Invalid email format')
    }

    try {
      const emailGSI = generateEmailGSIKeys(email)
      
      const result = await dynamoDBConnection.query({
        TableName: this.tableName,
        IndexName: 'GSI1-EmailIndex',
        KeyConditionExpression: 'GSI1PK = :emailPK AND GSI1SK = :emailSK',
        ExpressionAttributeValues: {
          ':emailPK': emailGSI.GSI1PK,
          ':emailSK': emailGSI.GSI1SK,
        },
        Limit: 1,
      })

      if (!result.Items || result.Items.length === 0) {
        return null
      }

      const dynamoItem = result.Items[0] as DynamoUserItem
      const apiUser = dynamoItemToAPIUser(dynamoItem)
      
      return {
        ...apiUser,
        password: dynamoItem.password,
      }
    } catch (error: any) {
      throw new Error(`Failed to get user by email with password: ${error.message}`)
    }
  }

  // Update a user
  async updateUser(userId: string, updates: UpdateUserRequest): Promise<APIUser> {
    try {
      // Check if user exists
      const currentUser = await this.getUser(userId)
      if (!currentUser) {
        throw new Error('User not found')
      }

      // Validate email if being updated
      if (updates.email && !validateEmail(updates.email)) {
        throw new Error('Invalid email format')
      }

      // Validate role if being updated
      if (updates.role && !validateUserRole(updates.role)) {
        throw new Error('Invalid user role')
      }

      // Check if new email already exists (if email is being updated)
      if (updates.email && updates.email !== currentUser.email) {
        const existingUser = await this.getUserByEmail(updates.email)
        if (existingUser && existingUser._id !== userId) {
          throw new Error('User with this email already exists')
        }
      }

      // Hash password if being updated
      const updatesWithHashedPassword = { ...updates }
      if (updates.password) {
        updatesWithHashedPassword.password = await this.hashPassword(updates.password)
      }

      // Create update expression
      const updateExpression = createUserUpdateExpression(updatesWithHashedPassword)

      // Update the user
      const result = await dynamoDBConnection.update({
        TableName: this.tableName,
        Key: {
          PK: userId,
          SK: 'USER',
        },
        ...updateExpression,
        ReturnValues: 'ALL_NEW',
      })

      return dynamoItemToAPIUser(result.Attributes as DynamoUserItem)
    } catch (error: any) {
      if (error.message.includes('email already exists') || error.message.includes('User not found')) {
        throw error
      }
      throw new Error(`Failed to update user: ${error.message}`)
    }
  }

  // Delete a user
  async deleteUser(userId: string): Promise<void> {
    try {
      await dynamoDBConnection.delete({
        TableName: this.tableName,
        Key: {
          PK: userId,
          SK: 'USER',
        },
        ConditionExpression: 'attribute_exists(PK)', // Ensure user exists
      })
    } catch (error: any) {
      if (error.name === 'ConditionalCheckFailedException') {
        throw new Error('User not found')
      }
      throw new Error(`Failed to delete user: ${error.message}`)
    }
  }

  // List users with pagination
  async listUsers(options: PaginationOptions & { role?: string } = {}): Promise<PaginatedResult<APIUser>> {
    const { limit = 20, exclusiveStartKey, role } = options

    try {
      let filterExpression = undefined
      let expressionAttributeNames = undefined
      let expressionAttributeValues = undefined

      // Add role filter if specified
      if (role) {
        if (!validateUserRole(role)) {
          throw new Error('Invalid user role')
        }
        filterExpression = '#role = :role'
        expressionAttributeNames = { '#role': 'role' }
        expressionAttributeValues = { ':role': role }
      }

      const result = await dynamoDBConnection.scan({
        TableName: this.tableName,
        FilterExpression: filterExpression,
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        Limit: limit,
        ExclusiveStartKey: exclusiveStartKey,
      })

      // Transform items to API format
      const users = result.Items?.map((item: DynamoUserItem) => dynamoItemToAPIUser(item)) || []

      return {
        items: users,
        lastEvaluatedKey: result.LastEvaluatedKey,
        hasMore: !!result.LastEvaluatedKey,
        totalCount: result.Count,
      }
    } catch (error: any) {
      throw new Error(`Failed to list users: ${error.message}`)
    }
  }

  // Get users by role
  async getUsersByRole(role: string, options: PaginationOptions = {}): Promise<PaginatedResult<APIUser>> {
    return this.listUsers({ ...options, role })
  }

  // Get active users (non-admin users)
  async getActiveUsers(options: PaginationOptions = {}): Promise<PaginatedResult<APIUser>> {
    return this.listUsers({ ...options, role: 'student' })
  }

  // Authentication methods
  async authenticateUser(email: string, password: string): Promise<APIUser | null> {
    try {
      const userWithPassword = await this.getUserByEmailWithPassword(email)
      if (!userWithPassword) {
        return null
      }

      const isPasswordValid = await this.comparePassword(password, userWithPassword.password)
      if (!isPasswordValid) {
        return null
      }

      // Update last login timestamp
      await this.updateLastLogin(userWithPassword._id)

      // Return user without password
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { password: _password, ...userWithoutPassword } = userWithPassword
      return userWithoutPassword
    } catch (error: any) {
      throw new Error(`Authentication failed: ${error.message}`)
    }
  }

  // Update last login timestamp
  async updateLastLogin(userId: string): Promise<void> {
    try {
      await dynamoDBConnection.update({
        TableName: this.tableName,
        Key: {
          PK: userId,
          SK: 'USER',
        },
        UpdateExpression: 'SET lastLogin = :timestamp',
        ExpressionAttributeValues: {
          ':timestamp': getCurrentTimestamp(),
        },
      })
    } catch (error: any) {
      // Don't throw error for last login update to avoid breaking authentication
      console.error(`Failed to update last login for user ${userId}:`, error)
    }
  }

  // Favorite management
  async addToFavorites(userId: string, songId: string): Promise<APIUser> {
    try {
      const user = await this.getUser(userId)
      if (!user) {
        throw new Error('User not found')
      }

      // Check if song is already in favorites
      if (user.favorites.includes(songId)) {
        return user // Already in favorites
      }

      const updatedFavorites = [...user.favorites, songId]
      return await this.updateUser(userId, { favorites: updatedFavorites })
    } catch (error: any) {
      throw new Error(`Failed to add to favorites: ${error.message}`)
    }
  }

  async removeFromFavorites(userId: string, songId: string): Promise<APIUser> {
    try {
      const user = await this.getUser(userId)
      if (!user) {
        throw new Error('User not found')
      }

      const updatedFavorites = user.favorites.filter(id => id !== songId)
      return await this.updateUser(userId, { favorites: updatedFavorites })
    } catch (error: any) {
      throw new Error(`Failed to remove from favorites: ${error.message}`)
    }
  }

  async getFavorites(userId: string): Promise<string[]> {
    try {
      const user = await this.getUser(userId)
      if (!user) {
        throw new Error('User not found')
      }

      return user.favorites
    } catch (error: any) {
      throw new Error(`Failed to get favorites: ${error.message}`)
    }
  }

  // Admin operations
  async makeAdmin(userId: string): Promise<APIUser> {
    return await this.updateUser(userId, { role: 'admin' })
  }

  async removeAdmin(userId: string): Promise<APIUser> {
    return await this.updateUser(userId, { role: 'student' })
  }

  async isAdmin(userId: string): Promise<boolean> {
    try {
      const user = await this.getUser(userId)
      return user?.role === 'admin' || false
    } catch (error: any) {
      return false
    }
  }

  // Password management
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    try {
      const userWithPassword = await this.getUserWithPassword(userId)
      if (!userWithPassword) {
        throw new Error('User not found')
      }

      // Verify current password
      const isCurrentPasswordValid = await this.comparePassword(currentPassword, userWithPassword.password)
      if (!isCurrentPasswordValid) {
        throw new Error('Current password is incorrect')
      }

      // Validate new password
      if (newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters long')
      }

      // Update password
      await this.updateUser(userId, { password: newPassword })
    } catch (error: any) {
      throw new Error(`Failed to change password: ${error.message}`)
    }
  }

  async resetPassword(userId: string, newPassword: string): Promise<void> {
    try {
      // Validate new password
      if (newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters long')
      }

      // Update password
      await this.updateUser(userId, { password: newPassword })
    } catch (error: any) {
      throw new Error(`Failed to reset password: ${error.message}`)
    }
  }

  // Utility methods
  private async hashPassword(password: string): Promise<string> {
    try {
      const saltRounds = 12
      return await bcrypt.hash(password, saltRounds)
    } catch (error: any) {
      throw new Error('Password hashing failed')
    }
  }

  private async comparePassword(candidatePassword: string, hashedPassword: string): Promise<boolean> {
    try {
      return await bcrypt.compare(candidatePassword, hashedPassword)
    } catch (error: any) {
      throw new Error('Password comparison failed')
    }
  }

  // Batch operations
  async batchGetUsers(userIds: string[]): Promise<APIUser[]> {
    if (userIds.length === 0) {
      return []
    }

    try {
      // DynamoDB batch get limit is 100 items
      const batches = []
      for (let i = 0; i < userIds.length; i += 100) {
        batches.push(userIds.slice(i, i + 100))
      }

      const allUsers: APIUser[] = []

      for (const batch of batches) {
        const keys = batch.map(id => ({ PK: id, SK: 'USER' }))
        
        const result = await dynamoDBConnection.batchGet({
          RequestItems: {
            [this.tableName]: {
              Keys: keys,
            },
          },
        })

        const users = result.Responses?.[this.tableName]?.map((item: DynamoUserItem) => 
          dynamoItemToAPIUser(item)
        ) || []

        allUsers.push(...users)
      }

      return allUsers
    } catch (error: any) {
      throw new Error(`Failed to batch get users: ${error.message}`)
    }
  }

  // Statistics
  async getUserStats(): Promise<{
    totalUsers: number
    adminUsers: number
    studentUsers: number
    recentUsers: number // Users created in last 30 days
  }> {
    try {
      // Get all users
      const allUsersResult = await dynamoDBConnection.scan({
        TableName: this.tableName,
        ProjectionExpression: '#role, createdAt',
        ExpressionAttributeNames: {
          '#role': 'role',
        },
      })

      const users = allUsersResult.Items || []
      const thirtyDaysAgo = getCurrentTimestamp() - (30 * 24 * 60 * 60) // 30 days in seconds

      const stats = {
        totalUsers: users.length,
        adminUsers: users.filter((user: any) => user.role === 'admin').length,
        studentUsers: users.filter((user: any) => user.role === 'student').length,
        recentUsers: users.filter((user: any) => user.createdAt > thirtyDaysAgo).length,
      }

      return stats
    } catch (error: any) {
      throw new Error(`Failed to get user stats: ${error.message}`)
    }
  }
}

// Export singleton instance
export const dynamoDBUserService = new DynamoDBUserService()
export default dynamoDBUserService