#!/usr/bin/env node

/**
 * Script to check user details including password status
 */

require('dotenv').config({ path: '.env.production' });

// Import DynamoDB user service
const { dynamoDBUserService } = require('../dist/services/DynamoDBUserService');
const { connectDynamoDB } = require('../dist/services/DynamoDBService');

async function checkUser(email) {
  try {
    console.log('🔌 Connecting to DynamoDB...');
    await connectDynamoDB();
    console.log('✅ Connected to DynamoDB');

    console.log(`\n🔍 Checking user: ${email}`);
    const user = await dynamoDBUserService.getUserByEmail(email);

    if (!user) {
      console.log('❌ User not found!');
      return;
    }

    console.log(`\n👤 User Details:`);
    console.log(`   Name: ${user.name}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Role: ${user.role}`);
    console.log(`   User ID: ${user._id}`);
    console.log(`   Created: ${user.createdAt}`);
    console.log(`   Updated: ${user.updatedAt}`);
    console.log(`   Has Password: ${user.password ? 'YES' : 'NO'}`);
    console.log(`   Password Length: ${user.password ? user.password.length : 0} characters`);
    console.log(`   Favorites: ${user.favorites?.length || 0} songs`);

    if (!user.password) {
      console.log('\n⚠️  WARNING: User has no password set!');
      console.log('   This user cannot log in until a password is set.');
    } else {
      console.log('\n✅ User has a password and should be able to log in.');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    console.log('\n🔌 DynamoDB connection closed');
  }
}

// Get email from command line argument
const email = process.argv[2] || 'lakshanth@gmail.com';
checkUser(email);