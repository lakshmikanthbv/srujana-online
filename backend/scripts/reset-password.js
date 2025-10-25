#!/usr/bin/env node

/**
 * Script to reset a user's password
 */

const bcrypt = require('bcryptjs');
require('dotenv').config({ path: '.env.production' });

// Import DynamoDB user service
const { dynamoDBUserService } = require('../dist/services/DynamoDBUserService');
const { connectDynamoDB } = require('../dist/services/DynamoDBService');

async function resetPassword(email, newPassword) {
  try {
    console.log('🔌 Connecting to DynamoDB...');
    await connectDynamoDB();
    console.log('✅ Connected to DynamoDB');

    console.log(`\n🔍 Looking for user: ${email}`);
    const user = await dynamoDBUserService.getUserByEmail(email);

    if (!user) {
      console.log('❌ User not found!');
      return;
    }

    console.log(`\n👤 Found user: ${user.name} (${user.email})`);
    console.log(`   Current role: ${user.role}`);

    console.log('\n🔐 Hashing new password...');
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

    console.log('💾 Updating password in database...');
    await dynamoDBUserService.updateUser(user._id, { password: newPassword });

    console.log('✅ Password updated successfully!');
    console.log(`\n🔑 New login credentials:`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Password: ${newPassword}`);
    console.log(`   Role: ${user.role}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    console.log('\n🔌 DynamoDB connection closed');
  }
}

// Get email and password from command line arguments
const email = process.argv[2] || 'lakshanth@gmail.com';
const password = process.argv[3] || 'admin123';

console.log(`🔄 Resetting password for: ${email}`);
console.log(`🔑 New password will be: ${password}`);

resetPassword(email, password);