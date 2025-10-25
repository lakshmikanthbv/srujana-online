#!/usr/bin/env node

/**
 * Production Secrets Generator for Srujana Online Platform
 * 
 * This script generates cryptographically secure secrets for production deployment:
 * - JWT Secret (64+ characters)
 * - API Keys
 * - Database passwords
 * 
 * Usage:
 *   node scripts/generate-production-secrets.js
 *   node scripts/generate-production-secrets.js --jwt-only
 *   node scripts/generate-production-secrets.js --output-env
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

class ProductionSecretsGenerator {
  constructor() {
    this.secrets = {};
  }

  /**
   * Generate a cryptographically secure JWT secret
   * @param {number} length - Length of the secret (minimum 64)
   * @returns {string} Secure JWT secret
   */
  generateJWTSecret(length = 128) {
    if (length < 64) {
      throw new Error('JWT secret must be at least 64 characters long for production security');
    }

    // Generate random bytes and convert to base64
    const randomBytes = crypto.randomBytes(Math.ceil(length * 3 / 4));
    let secret = randomBytes.toString('base64').slice(0, length);
    
    // Ensure the secret contains mixed case, numbers, and special characters
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}|;:,.<>?';
    const secureSecret = [];
    
    // Add required character types
    secureSecret.push(this.getRandomChar('ABCDEFGHIJKLMNOPQRSTUVWXYZ')); // Uppercase
    secureSecret.push(this.getRandomChar('abcdefghijklmnopqrstuvwxyz')); // Lowercase
    secureSecret.push(this.getRandomChar('0123456789')); // Numbers
    secureSecret.push(this.getRandomChar('!@#$%^&*()_+-=[]{}|;:,.<>?')); // Special chars
    
    // Fill the rest with random characters from full charset
    for (let i = 4; i < length; i++) {
      secureSecret.push(this.getRandomChar(charset));
    }
    
    // Shuffle the array to randomize positions
    for (let i = secureSecret.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [secureSecret[i], secureSecret[j]] = [secureSecret[j], secureSecret[i]];
    }
    
    return secureSecret.join('');
  }

  /**
   * Get a random character from a charset
   * @param {string} charset - Character set to choose from
   * @returns {string} Random character
   */
  getRandomChar(charset) {
    const randomIndex = crypto.randomInt(0, charset.length);
    return charset[randomIndex];
  }

  /**
   * Generate a secure API key
   * @param {number} length - Length of the API key
   * @returns {string} Secure API key
   */
  generateAPIKey(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Generate a secure database password
   * @param {number} length - Length of the password
   * @returns {string} Secure database password
   */
  generateDatabasePassword(length = 24) {
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let password = '';
    
    for (let i = 0; i < length; i++) {
      password += this.getRandomChar(charset);
    }
    
    return password;
  }

  /**
   * Generate all production secrets
   * @returns {Object} Object containing all generated secrets
   */
  generateAllSecrets() {
    console.log('🔐 Generating production secrets...\n');
    
    this.secrets = {
      jwtSecret: this.generateJWTSecret(128),
      apiKey: this.generateAPIKey(32),
      databasePassword: this.generateDatabasePassword(24),
      sessionSecret: this.generateJWTSecret(64),
      encryptionKey: this.generateAPIKey(32)
    };

    console.log('✅ Generated the following secrets:');
    console.log(`   - JWT Secret: ${this.secrets.jwtSecret.length} characters`);
    console.log(`   - API Key: ${this.secrets.apiKey.length} characters`);
    console.log(`   - Database Password: ${this.secrets.databasePassword.length} characters`);
    console.log(`   - Session Secret: ${this.secrets.sessionSecret.length} characters`);
    console.log(`   - Encryption Key: ${this.secrets.encryptionKey.length} characters`);
    
    return this.secrets;
  }

  /**
   * Validate secret strength
   * @param {string} secret - Secret to validate
   * @returns {Object} Validation result
   */
  validateSecretStrength(secret) {
    const validation = {
      isValid: true,
      issues: [],
      strength: 'weak'
    };

    // Check length
    if (secret.length < 32) {
      validation.isValid = false;
      validation.issues.push('Secret is too short (minimum 32 characters)');
    }

    // Check character diversity
    const hasUppercase = /[A-Z]/.test(secret);
    const hasLowercase = /[a-z]/.test(secret);
    const hasNumbers = /[0-9]/.test(secret);
    const hasSpecialChars = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(secret);

    if (!hasUppercase) validation.issues.push('Missing uppercase letters');
    if (!hasLowercase) validation.issues.push('Missing lowercase letters');
    if (!hasNumbers) validation.issues.push('Missing numbers');
    if (!hasSpecialChars) validation.issues.push('Missing special characters');

    // Determine strength
    const diversityScore = [hasUppercase, hasLowercase, hasNumbers, hasSpecialChars].filter(Boolean).length;
    
    if (secret.length >= 64 && diversityScore === 4) {
      validation.strength = 'very strong';
    } else if (secret.length >= 48 && diversityScore >= 3) {
      validation.strength = 'strong';
    } else if (secret.length >= 32 && diversityScore >= 2) {
      validation.strength = 'medium';
    }

    if (validation.issues.length === 0) {
      validation.isValid = true;
    }

    return validation;
  }

  /**
   * Update production environment file with generated secrets
   * @param {string} envFilePath - Path to the environment file
   */
  updateProductionEnvFile(envFilePath) {
    try {
      let envContent = fs.readFileSync(envFilePath, 'utf8');
      
      // Replace JWT_SECRET placeholder
      const jwtSecretRegex = /JWT_SECRET=.*/;
      if (jwtSecretRegex.test(envContent)) {
        envContent = envContent.replace(jwtSecretRegex, `JWT_SECRET=${this.secrets.jwtSecret}`);
        console.log('✅ Updated JWT_SECRET in production environment file');
      } else {
        console.log('⚠️  JWT_SECRET not found in environment file');
      }
      
      // Write updated content back to file
      fs.writeFileSync(envFilePath, envContent, 'utf8');
      console.log(`✅ Updated production environment file: ${envFilePath}`);
      
    } catch (error) {
      console.error('❌ Error updating production environment file:', error.message);
    }
  }

  /**
   * Generate AWS Systems Manager Parameter Store commands
   * @returns {string[]} Array of AWS CLI commands
   */
  generateAWSParameterStoreCommands() {
    const commands = [
      `# Store JWT Secret in Parameter Store`,
      `aws ssm put-parameter \\`,
      `  --name "/srujana-online/prod/jwt-secret" \\`,
      `  --value "${this.secrets.jwtSecret}" \\`,
      `  --type "SecureString" \\`,
      `  --description "JWT Secret for Srujana Online Production" \\`,
      `  --overwrite`,
      ``,
      `# Store API Key in Parameter Store`,
      `aws ssm put-parameter \\`,
      `  --name "/srujana-online/prod/api-key" \\`,
      `  --value "${this.secrets.apiKey}" \\`,
      `  --type "SecureString" \\`,
      `  --description "API Key for Srujana Online Production" \\`,
      `  --overwrite`,
      ``,
      `# Verify parameters were created`,
      `aws ssm get-parameters \\`,
      `  --names "/srujana-online/prod/jwt-secret" "/srujana-online/prod/api-key" \\`,
      `  --with-decryption`
    ];

    return commands;
  }

  /**
   * Display secrets securely (masked for security)
   * @param {boolean} showFull - Whether to show full secrets (dangerous)
   */
  displaySecrets(showFull = false) {
    console.log('\n🔐 Generated Production Secrets:');
    console.log('=====================================');
    
    Object.entries(this.secrets).forEach(([key, value]) => {
      const displayValue = showFull ? value : `${value.substring(0, 8)}...${value.substring(value.length - 8)}`;
      console.log(`${key.padEnd(20)}: ${displayValue}`);
    });
    
    if (!showFull) {
      console.log('\n⚠️  Secrets are masked for security. Use --show-full to display complete values.');
      console.log('⚠️  Store these secrets securely and never commit them to version control.');
    }
  }

  /**
   * Save secrets to a secure file
   * @param {string} outputPath - Path to save secrets
   */
  saveSecretsToFile(outputPath) {
    const secretsData = {
      generated: new Date().toISOString(),
      environment: 'production',
      secrets: this.secrets,
      awsCommands: this.generateAWSParameterStoreCommands()
    };

    fs.writeFileSync(outputPath, JSON.stringify(secretsData, null, 2), 'utf8');
    console.log(`✅ Secrets saved to: ${outputPath}`);
    console.log('⚠️  Remember to delete this file after storing secrets in AWS Parameter Store');
  }
}

// CLI Interface
function main() {
  const args = process.argv.slice(2);
  const generator = new ProductionSecretsGenerator();

  // Parse command line arguments
  const jwtOnly = args.includes('--jwt-only');
  const outputEnv = args.includes('--output-env');
  const showFull = args.includes('--show-full');
  const saveToFile = args.includes('--save-file');

  try {
    if (jwtOnly) {
      // Generate only JWT secret
      const jwtSecret = generator.generateJWTSecret(128);
      console.log('🔐 Generated JWT Secret:');
      console.log(jwtSecret);
      
      // Validate the generated secret
      const validation = generator.validateSecretStrength(jwtSecret);
      console.log(`\n✅ Secret strength: ${validation.strength}`);
      
      if (!validation.isValid) {
        console.log('⚠️  Issues found:');
        validation.issues.forEach(issue => console.log(`   - ${issue}`));
      }
      
    } else {
      // Generate all secrets
      generator.generateAllSecrets();
      generator.displaySecrets(showFull);
      
      // Update production environment file if requested
      if (outputEnv) {
        const envFilePath = path.join(__dirname, '..', '.env.production');
        generator.updateProductionEnvFile(envFilePath);
      }
      
      // Save to file if requested
      if (saveToFile) {
        const outputPath = path.join(__dirname, '..', 'production-secrets.json');
        generator.saveSecretsToFile(outputPath);
      }
      
      // Display AWS Parameter Store commands
      console.log('\n📋 AWS Parameter Store Commands:');
      console.log('=====================================');
      const commands = generator.generateAWSParameterStoreCommands();
      commands.forEach(cmd => console.log(cmd));
    }
    
  } catch (error) {
    console.error('❌ Error generating secrets:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = ProductionSecretsGenerator;