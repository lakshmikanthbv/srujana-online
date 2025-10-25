#!/usr/bin/env node

/**
 * Simple script to list all users in the database
 */

require('dotenv').config({ path: '.env.production' });

// Import DynamoDB user service
const { dynamoDBUserService } = require('../dist/services/DynamoDBUserService');
const { connectDynamoDB } = require('../dist/services/DynamoDBService');

async function listUsers() {
  try {
    console.log('🔌 Connecting to DynamoDB...');
    await connectDynamoDB();
    console.log('✅ Connected to DynamoDB');

    console.log('\n📋 Fetching all users...');
    const result = await dynamoDBUserService.listUsers({ limit: 100 });
    const users = result.items;

    console.log(`\n👥 Found ${users.length} users:\n`);
    
    users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.name} (${user.email})`);
      console.log(`   Role: ${user.role}`);
      console.log(`   ID: ${user._id}`);
      console.log(`   Created: ${user.createdAt}`);
      console.log(`   Favorites: ${user.favorites?.length || 0} songs`);
      console.log('');
    });

    console.log(`📊 Summary:`);
    console.log(`   Total users: ${users.length}`);
    console.log(`   Admins: ${users.filter(u => u.role === 'admin').length}`);
    console.log(`   Students: ${users.filter(u => u.role === 'student').length}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    console.log('\n🔌 DynamoDB connection closed');
  }
}

listUsers();