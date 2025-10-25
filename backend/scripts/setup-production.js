#!/usr/bin/env node

/**
 * Production Setup Script for SrujanaOnline
 * 
 * This script sets up initial data for production deployment:
 * 1. Creates initial admin user
 * 2. Sets up category data
 * 3. Validates DynamoDB connection
 */

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand } = require('@aws-sdk/lib-dynamodb');
const bcrypt = require('bcryptjs');

// Configure AWS
const client = new DynamoDBClient({ region: 'ap-south-1' });
const dynamodb = DynamoDBDocumentClient.from(client);

// DynamoDB table names from CDK outputs
const TABLES = {
  songs: 'SrujanaOnline-Songs-prod',
  users: 'SrujanaOnline-Users-prod',
  categories: 'SrujanaOnline-Categories-prod'
};

// Default categories for the application
const DEFAULT_CATEGORIES = [
  { name: 'Bhava Geete', description: 'Devotional songs expressing emotions and feelings' },
  { name: 'Janapada Geete', description: 'Folk songs representing cultural heritage' },
  { name: 'Devara Naama', description: 'Songs praising the names of deities' },
  { name: 'Tatva Geete', description: 'Philosophical songs about spiritual principles' },
  { name: 'Desha Bhakti Geete', description: 'Patriotic songs expressing love for the country' },
  { name: 'Others', description: 'Other miscellaneous songs' }
];

// Default admin user
const DEFAULT_ADMIN = {
  email: 'admin@srujanaonline.com',
  password: 'Admin@123456', // Should be changed after first login
  name: 'System Administrator',
  role: 'admin'
};

/**
 * Create initial admin user
 */
async function createAdminUser() {
  console.log('Creating initial admin user...');
  
  try {
    // Check if admin user already exists
    const existingUser = await dynamodb.send(new GetCommand({
      TableName: TABLES.users,
      Key: {
        PK: `USER#${DEFAULT_ADMIN.email}`,
        SK: 'PROFILE'
      }
    }));

    if (existingUser.Item) {
      console.log('✓ Admin user already exists');
      return;
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(DEFAULT_ADMIN.password, 10);
    const userId = `user_${Date.now()}`;
    const timestamp = Date.now();

    // Create user item
    const userItem = {
      PK: `USER#${DEFAULT_ADMIN.email}`,
      SK: 'PROFILE',
      userId,
      email: DEFAULT_ADMIN.email,
      name: DEFAULT_ADMIN.name,
      password: hashedPassword,
      role: DEFAULT_ADMIN.role,
      isActive: true,
      emailVerified: true,
      createdAt: timestamp,
      updatedAt: timestamp,
      // GSI attributes for email lookup
      GSI1PK: `EMAIL#${DEFAULT_ADMIN.email}`,
      GSI1SK: 'USER'
    };

    await dynamodb.send(new PutCommand({
      TableName: TABLES.users,
      Item: userItem
    }));

    console.log('✓ Admin user created successfully');
    console.log(`  Email: ${DEFAULT_ADMIN.email}`);
    console.log(`  Password: ${DEFAULT_ADMIN.password}`);
    console.log('  ⚠️  Please change the password after first login!');

  } catch (error) {
    console.error('✗ Failed to create admin user:', error.message);
    throw error;
  }
}

/**
 * Set up category data
 */
async function setupCategories() {
  console.log('Setting up categories...');
  
  try {
    for (const category of DEFAULT_CATEGORIES) {
      // Check if category already exists
      const existingCategory = await dynamodb.send(new GetCommand({
        TableName: TABLES.categories,
        Key: {
          PK: `CATEGORY#${category.name}`,
          SK: 'METADATA'
        }
      }));

      if (existingCategory.Item) {
        console.log(`✓ Category "${category.name}" already exists`);
        continue;
      }

      // Create category item
      const categoryItem = {
        PK: `CATEGORY#${category.name}`,
        SK: 'METADATA',
        name: category.name,
        description: category.description,
        songCount: 0,
        isActive: true,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      await dynamodb.send(new PutCommand({
        TableName: TABLES.categories,
        Item: categoryItem
      }));

      console.log(`✓ Category "${category.name}" created`);
    }

  } catch (error) {
    console.error('✗ Failed to setup categories:', error.message);
    throw error;
  }
}

/**
 * Validate DynamoDB connection and tables
 */
async function validateTables() {
  console.log('Validating DynamoDB tables...');
  
  try {
    for (const [tableName, tableArn] of Object.entries(TABLES)) {
      // Try to describe the table
      const result = await dynamodb.send(new ScanCommand({
        TableName: tableArn,
        Limit: 1
      }));
      
      console.log(`✓ Table "${tableName}" (${tableArn}) is accessible`);
    }
  } catch (error) {
    console.error('✗ Failed to validate tables:', error.message);
    throw error;
  }
}

/**
 * Main setup function
 */
async function main() {
  console.log('🚀 Starting SrujanaOnline Production Setup...\n');
  
  try {
    // Validate tables first
    await validateTables();
    console.log();
    
    // Create admin user
    await createAdminUser();
    console.log();
    
    // Setup categories
    await setupCategories();
    console.log();
    
    console.log('✅ Production setup completed successfully!');
    console.log('\nNext steps:');
    console.log('1. Login to the admin panel with the credentials above');
    console.log('2. Change the default admin password');
    console.log('3. Start uploading songs');
    console.log('\nApplication URLs:');
    console.log('- Frontend: https://dncv8b516y1s6.cloudfront.net');
    console.log('- API: https://uo5xitzt09.execute-api.ap-south-1.amazonaws.com/prod/');
    
  } catch (error) {
    console.error('\n❌ Setup failed:', error.message);
    process.exit(1);
  }
}

// Run the setup
if (require.main === module) {
  main();
}

module.exports = { main, createAdminUser, setupCategories, validateTables };