#!/usr/bin/env node

/**
 * Script to make a user an admin
 */

require('dotenv').config({ path: '.env.production' });

// Import DynamoDB user service
const { dynamoDBUserService } = require('../dist/services/DynamoDBUserService');
const { connectDynamoDB } = require('../dist/services/DynamoDBService');

async function makeAdmin(email) {
  try {
    console.log('🔌 Connecting to DynamoDB...');
    await connectDynamoDB();
    console.log('✅ Connected to DynamoDB');

    console.log(`\n🔍 Looking for user with email: ${email}`);
    const user = await dynamoDBUserService.getUserByEmail(email);

    if (!user) {
      console.log('❌ User not found!');
      return;
    }

    console.log(`\n👤 Found user: ${user.name} (${user.email})`);
    console.log(`   Current role: ${user.role}`);
    console.log(`   User ID: ${user._id}`);

    if (user.role === 'admin') {
      console.log('✅ User is already an admin!');
      return;
    }

    console.log('\n🔄 Updating user role to admin...');
    await dynamoDBUserService.updateUser(user._id, { role: 'admin' });

    console.log('✅ Successfully updated user role to admin!');
    console.log(`\n👑 ${user.name} is now an admin user.`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    console.log('\n🔌 DynamoDB connection closed');
  }
}

// Get email from command line argument or use default
const email = process.argv[2] || 'lakshanth@gmail.com';
makeAdmin(email);