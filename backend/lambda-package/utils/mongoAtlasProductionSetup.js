"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MongoAtlasProductionSetup = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const database_1 = require("../config/database");
const connectionTimeoutWrapper_1 = require("./connectionTimeoutWrapper");
class MongoAtlasProductionSetup {
    constructor(connectionUri) {
        this.testTimeout = 10000;
        this.connectionUri = connectionUri || process.env.MONGODB_URI || '';
        if (!this.connectionUri) {
            throw new Error('MongoDB URI is required. Set MONGODB_URI environment variable.');
        }
    }
    parseConnectionString() {
        console.log('🔍 Parsing MongoDB Atlas connection string...');
        try {
            const url = new URL(this.connectionUri);
            const hostname = url.hostname;
            const clusterMatch = hostname.match(/^([^.]+)\.([^.]+)\.mongodb\.net$/);
            if (!clusterMatch) {
                throw new Error('Invalid MongoDB Atlas hostname format');
            }
            const [, clusterName, region] = clusterMatch;
            const searchParams = url.searchParams;
            const hasSSL = searchParams.get('ssl') === 'true' || url.protocol === 'mongodb+srv:';
            const hasRetryWrites = searchParams.get('retryWrites') === 'true';
            const hasWriteConcern = searchParams.has('w');
            const databaseName = url.pathname.substring(1) || 'test';
            const config = {
                uri: this.connectionUri,
                isValid: true,
                hasSSL,
                hasRetryWrites,
                hasWriteConcern,
                databaseName,
                clusterName,
                region,
            };
            console.log('✅ Connection string parsed successfully:', {
                clusterName,
                region,
                databaseName,
                hasSSL,
                hasRetryWrites,
                hasWriteConcern,
            });
            return config;
        }
        catch (error) {
            console.error('❌ Failed to parse connection string:', error);
            return {
                uri: this.connectionUri,
                isValid: false,
                hasSSL: false,
                hasRetryWrites: false,
                hasWriteConcern: false,
                databaseName: 'unknown',
                clusterName: 'unknown',
                region: 'unknown',
            };
        }
    }
    async testConnection() {
        console.log('🔌 Testing MongoDB Atlas connection...');
        const startTime = Date.now();
        try {
            await (0, connectionTimeoutWrapper_1.withConnectionTimeout)(async () => {
                await (0, database_1.connectDatabase)({ forceReconnect: true });
            }, this.testTimeout, 'atlas-connection-test');
            const isHealthy = await (0, database_1.checkDatabaseHealth)();
            if (!isHealthy) {
                throw new Error('Database health check failed after connection');
            }
            const clusterInfo = await this.getClusterInfo();
            const connectionTime = Date.now() - startTime;
            console.log('✅ MongoDB Atlas connection successful:', {
                connectionTime: `${connectionTime}ms`,
                cluster: clusterInfo.clusterName,
                tier: clusterInfo.tier,
                region: clusterInfo.region,
            });
            return {
                success: true,
                connectionTime,
                clusterInfo,
            };
        }
        catch (error) {
            const connectionTime = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : 'Unknown connection error';
            console.error('❌ MongoDB Atlas connection failed:', {
                error: errorMessage,
                connectionTime: `${connectionTime}ms`,
            });
            return {
                success: false,
                connectionTime,
                error: errorMessage,
            };
        }
        finally {
            try {
                await (0, database_1.disconnectDatabase)();
            }
            catch (error) {
                console.warn('⚠️ Warning: Failed to disconnect cleanly:', error);
            }
        }
    }
    async getClusterInfo() {
        try {
            const admin = mongoose_1.default.connection.db?.admin();
            if (!admin) {
                throw new Error('Cannot access database admin interface');
            }
            const serverStatus = await admin.serverStatus();
            const dbStats = await mongoose_1.default.connection.db?.stats();
            let replicationFactor = 1;
            try {
                const replSetStatus = await admin.replSetGetStatus();
                replicationFactor = replSetStatus.members?.length || 1;
            }
            catch (error) {
                console.log('ℹ️ Could not get replica set info (this is normal for some configurations)');
            }
            const clusterInfo = {
                clusterName: mongoose_1.default.connection.name || 'unknown',
                region: 'unknown',
                tier: this.determineTierFromStats(dbStats),
                version: serverStatus.version || 'unknown',
                storageSize: dbStats?.storageSize || 0,
                maxConnections: serverStatus.connections?.totalCreated || 0,
                currentConnections: serverStatus.connections?.current || 0,
                replicationFactor,
            };
            return clusterInfo;
        }
        catch (error) {
            console.warn('⚠️ Could not retrieve full cluster info:', error);
            return {
                clusterName: mongoose_1.default.connection.name || 'unknown',
                region: 'unknown',
                tier: 'unknown',
                version: 'unknown',
                storageSize: 0,
                maxConnections: 0,
                currentConnections: 0,
                replicationFactor: 1,
            };
        }
    }
    determineTierFromStats(dbStats) {
        if (!dbStats)
            return 'unknown';
        const storageSize = dbStats.storageSize || 0;
        const dataSize = dbStats.dataSize || 0;
        if (storageSize === 0 && dataSize < 5 * 1024 * 1024 * 1024) {
            return 'M0 (Free Tier)';
        }
        else if (storageSize < 10 * 1024 * 1024 * 1024) {
            return 'M2/M5';
        }
        else if (storageSize < 40 * 1024 * 1024 * 1024) {
            return 'M10';
        }
        else {
            return 'M20+';
        }
    }
    async verifyIPWhitelist() {
        console.log('🌐 Verifying IP whitelist configuration...');
        const recommendations = [];
        const warnings = [];
        try {
            const connectionResult = await this.testConnection();
            if (connectionResult.success) {
                console.log('✅ Current IP can connect to Atlas cluster');
                recommendations.push('Ensure 0.0.0.0/0 is added to Atlas IP whitelist for AWS Lambda access');
                warnings.push('Using 0.0.0.0/0 allows access from any IP. Consider using VPC peering for enhanced security in production.');
                return {
                    isConfigured: true,
                    recommendations,
                    warnings,
                };
            }
            else {
                console.error('❌ Cannot connect to Atlas cluster from current IP');
                recommendations.push('Add 0.0.0.0/0 to Atlas IP Access List to allow AWS Lambda connections', 'Alternatively, configure VPC peering between AWS and Atlas for enhanced security', 'Verify that the current IP is whitelisted for testing');
                warnings.push('Connection failed - this may indicate IP whitelist issues or network connectivity problems');
                return {
                    isConfigured: false,
                    recommendations,
                    warnings,
                };
            }
        }
        catch (error) {
            console.error('❌ IP whitelist verification failed:', error);
            recommendations.push('Check Atlas Network Access settings', 'Ensure IP Access List includes 0.0.0.0/0 for Lambda access', 'Verify network connectivity and DNS resolution');
            warnings.push('Could not verify IP whitelist configuration due to connection issues');
            return {
                isConfigured: false,
                recommendations,
                warnings,
            };
        }
    }
    async checkResourceSufficiency(expectedUsers = 1000, expectedConcurrent = 50) {
        console.log('📊 Checking cluster resource sufficiency...');
        const recommendations = [];
        const warnings = [];
        try {
            const connectionResult = await this.testConnection();
            if (!connectionResult.success || !connectionResult.clusterInfo) {
                throw new Error('Cannot assess resources - connection failed');
            }
            const clusterInfo = connectionResult.clusterInfo;
            const currentTier = clusterInfo.tier;
            console.log('📈 Current cluster configuration:', {
                tier: currentTier,
                maxConnections: clusterInfo.maxConnections,
                storageSize: `${Math.round(clusterInfo.storageSize / (1024 * 1024))}MB`,
                replicationFactor: clusterInfo.replicationFactor,
            });
            let sufficient = true;
            if (currentTier.includes('M0') || currentTier.includes('Free')) {
                console.log('ℹ️ Using MongoDB Atlas Free Tier (M0)');
                if (expectedUsers > 1000 || expectedConcurrent > 50) {
                    sufficient = false;
                    recommendations.push('Consider upgrading to M10 or higher for production workloads > 1000 users', 'M0 Free Tier has limitations: 512MB RAM, 5GB storage, 100 connections');
                }
                else {
                    recommendations.push('M0 Free Tier is suitable for your expected load (1000 users, 50 concurrent)', 'Monitor connection usage and storage as your application grows');
                }
                warnings.push('M0 Free Tier has no backup/restore capabilities', 'M0 clusters may experience occasional performance limitations', 'Consider upgrading to M10+ for production SLA and support');
            }
            else {
                recommendations.push(`Current tier (${currentTier}) should handle expected load well`, 'Monitor performance metrics and scale as needed');
            }
            if (clusterInfo.maxConnections > 0 &&
                expectedConcurrent > clusterInfo.maxConnections * 0.8) {
                sufficient = false;
                recommendations.push(`Expected concurrent users (${expectedConcurrent}) may exceed 80% of connection limit`, 'Consider connection pooling optimization or tier upgrade');
            }
            console.log(`${sufficient ? '✅' : '⚠️'} Resource assessment completed:`, {
                sufficient,
                currentTier,
                expectedLoad: `${expectedUsers} users, ${expectedConcurrent} concurrent`,
            });
            return {
                sufficient,
                currentTier,
                recommendations,
                warnings,
            };
        }
        catch (error) {
            console.error('❌ Resource sufficiency check failed:', error);
            recommendations.push('Could not assess cluster resources - verify connection', 'Manually review Atlas cluster configuration', 'Ensure cluster tier meets production requirements');
            warnings.push('Resource assessment failed - manual verification required');
            return {
                sufficient: false,
                currentTier: 'unknown',
                recommendations,
                warnings,
            };
        }
    }
    async runProductionReadinessCheck() {
        console.log('🚀 Running MongoDB Atlas production readiness check...\n');
        const recommendations = [];
        const warnings = [];
        try {
            console.log('1️⃣ Validating connection string...');
            const connectionConfig = this.parseConnectionString();
            const connectionStringValid = connectionConfig.isValid;
            if (!connectionStringValid) {
                recommendations.push('Fix MongoDB connection string format');
                warnings.push('Invalid connection string detected');
            }
            else {
                console.log('✅ Connection string is valid');
                if (!connectionConfig.hasSSL) {
                    warnings.push('SSL/TLS not explicitly enabled in connection string');
                    recommendations.push('Ensure SSL/TLS is enabled for production security');
                }
                if (!connectionConfig.hasRetryWrites) {
                    recommendations.push('Add retryWrites=true to connection string for better reliability');
                }
                if (!connectionConfig.hasWriteConcern) {
                    recommendations.push('Add w=majority to connection string for data durability');
                }
            }
            console.log('\n2️⃣ Testing authentication and connectivity...');
            const connectionResult = await this.testConnection();
            const authenticationWorking = connectionResult.success;
            if (!authenticationWorking) {
                recommendations.push('Verify MongoDB Atlas credentials', 'Check network connectivity to Atlas cluster');
                warnings.push(`Connection failed: ${connectionResult.error}`);
            }
            else {
                console.log('✅ Authentication and connectivity working');
            }
            console.log('\n3️⃣ Verifying IP whitelist configuration...');
            const ipWhitelistResult = await this.verifyIPWhitelist();
            const ipWhitelistConfigured = ipWhitelistResult.isConfigured;
            recommendations.push(...ipWhitelistResult.recommendations);
            warnings.push(...ipWhitelistResult.warnings);
            console.log('\n4️⃣ Checking resource sufficiency...');
            const resourceResult = await this.checkResourceSufficiency();
            const sufficientResources = resourceResult.sufficient;
            recommendations.push(...resourceResult.recommendations);
            warnings.push(...resourceResult.warnings);
            console.log('\n5️⃣ Checking backup and monitoring configuration...');
            const isFreeTier = resourceResult.currentTier.includes('M0') ||
                resourceResult.currentTier.includes('Free');
            const backupsEnabled = !isFreeTier;
            const monitoringEnabled = true;
            if (isFreeTier) {
                warnings.push('M0 Free Tier does not include automated backups');
                recommendations.push('Consider upgrading to M10+ for automated backup capabilities');
            }
            else {
                console.log('✅ Backup capabilities available (paid tier)');
            }
            console.log('✅ Atlas monitoring is available');
            const overallReady = connectionStringValid &&
                authenticationWorking &&
                ipWhitelistConfigured &&
                sufficientResources;
            const result = {
                ipWhitelistConfigured,
                connectionStringValid,
                authenticationWorking,
                sufficientResources,
                backupsEnabled,
                monitoringEnabled,
                overallReady,
                recommendations: [...new Set(recommendations)],
                warnings: [...new Set(warnings)],
            };
            console.log('\n📋 Production Readiness Summary:');
            console.log(`   IP Whitelist: ${ipWhitelistConfigured ? '✅' : '❌'}`);
            console.log(`   Connection String: ${connectionStringValid ? '✅' : '❌'}`);
            console.log(`   Authentication: ${authenticationWorking ? '✅' : '❌'}`);
            console.log(`   Resources: ${sufficientResources ? '✅' : '⚠️'}`);
            console.log(`   Backups: ${backupsEnabled ? '✅' : '⚠️'}`);
            console.log(`   Monitoring: ${monitoringEnabled ? '✅' : '❌'}`);
            console.log(`   Overall Ready: ${overallReady ? '🟢' : '🔴'}`);
            if (recommendations.length > 0) {
                console.log('\n💡 Recommendations:');
                recommendations.forEach((rec, index) => {
                    console.log(`   ${index + 1}. ${rec}`);
                });
            }
            if (warnings.length > 0) {
                console.log('\n⚠️ Warnings:');
                warnings.forEach((warning, index) => {
                    console.log(`   ${index + 1}. ${warning}`);
                });
            }
            return result;
        }
        catch (error) {
            console.error('\n❌ Production readiness check failed:', error);
            return {
                ipWhitelistConfigured: false,
                connectionStringValid: false,
                authenticationWorking: false,
                sufficientResources: false,
                backupsEnabled: false,
                monitoringEnabled: false,
                overallReady: false,
                recommendations: [
                    'Fix critical errors before proceeding with production deployment',
                    'Verify MongoDB Atlas configuration and credentials',
                    'Check network connectivity and DNS resolution',
                ],
                warnings: [
                    `Production readiness check failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
                ],
            };
        }
    }
    generateProductionConfig() {
        this.parseConnectionString();
        const url = new URL(this.connectionUri);
        url.searchParams.set('retryWrites', 'true');
        url.searchParams.set('w', 'majority');
        url.searchParams.set('maxPoolSize', '3');
        url.searchParams.set('maxIdleTimeMS', '10000');
        url.searchParams.set('serverSelectionTimeoutMS', '2000');
        url.searchParams.set('connectTimeoutMS', '3000');
        const optimizedConnectionString = url.toString();
        const environmentVariables = {
            NODE_ENV: 'production',
            MONGODB_URI: optimizedConnectionString,
        };
        const atlasSettings = [
            'Add 0.0.0.0/0 to IP Access List for AWS Lambda connectivity',
            'Enable database access for your application user',
            'Configure connection limits appropriate for your tier',
            'Set up Atlas monitoring and alerting',
            'Consider enabling Atlas Search if using text search features',
            'Review and optimize index usage for production queries',
        ];
        return {
            connectionString: optimizedConnectionString,
            environmentVariables,
            atlasSettings,
        };
    }
}
exports.MongoAtlasProductionSetup = MongoAtlasProductionSetup;
exports.default = MongoAtlasProductionSetup;
if (require.main === module) {
    try {
        require('dotenv').config();
    }
    catch (error) {
        console.log('ℹ️ dotenv not available, using system environment variables');
    }
    const setup = new MongoAtlasProductionSetup();
    setup
        .runProductionReadinessCheck()
        .then(result => {
        if (result.overallReady) {
            console.log('\n🎉 MongoDB Atlas is ready for production deployment!');
            process.exit(0);
        }
        else {
            console.log('\n⚠️ MongoDB Atlas requires configuration before production deployment.');
            console.log('Please address the recommendations above.');
            process.exit(1);
        }
    })
        .catch(error => {
        console.error('\n❌ Production readiness check failed:', error);
        process.exit(1);
    });
}
//# sourceMappingURL=mongoAtlasProductionSetup.js.map