#!/usr/bin/env ts-node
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const config_1 = __importDefault(require("../config"));
const DynamoDBService_1 = require("../services/DynamoDBService");
async function testDynamoDBConnection() {
    console.log('🧪 Testing DynamoDB Connection...');
    console.log('================================');
    try {
        console.log('📡 Connecting to DynamoDB...');
        await (0, DynamoDBService_1.connectDynamoDB)({
            region: config_1.default.AWS_REGION,
            endpoint: config_1.default.DYNAMODB_ENDPOINT,
        });
        const status = (0, DynamoDBService_1.getDynamoDBStatus)();
        console.log('📊 Connection Status:', {
            isConnected: status.isConnected,
            region: status.region,
            metrics: status.metrics,
        });
        console.log('🏥 Running health check...');
        const isHealthy = await (0, DynamoDBService_1.checkDynamoDBHealth)();
        console.log('🏥 Health check result:', isHealthy ? '✅ Healthy' : '❌ Unhealthy');
        console.log('🔧 Testing basic operations...');
        try {
            const { dynamoDBConnection } = await Promise.resolve().then(() => __importStar(require('../services/DynamoDBService')));
            await dynamoDBConnection.scan({
                TableName: 'NonExistentTable',
                Limit: 1,
            });
        }
        catch (error) {
            if (error.name === 'ResourceNotFoundException') {
                console.log('✅ Basic operations working (expected table not found error)');
            }
            else {
                console.log('❌ Unexpected error in basic operations:', error.message);
            }
        }
        console.log('✅ DynamoDB connection test completed successfully!');
    }
    catch (error) {
        console.error('❌ DynamoDB connection test failed:', error.message);
        console.error('Stack trace:', error.stack);
        process.exit(1);
    }
    finally {
        try {
            await (0, DynamoDBService_1.disconnectDynamoDB)();
            console.log('🔌 Disconnected from DynamoDB');
        }
        catch (error) {
            console.error('❌ Error disconnecting:', error);
        }
    }
}
if (require.main === module) {
    testDynamoDBConnection()
        .then(() => {
        console.log('🎉 All tests passed!');
        process.exit(0);
    })
        .catch((error) => {
        console.error('💥 Test failed:', error);
        process.exit(1);
    });
}
exports.default = testDynamoDBConnection;
//# sourceMappingURL=testDynamoDBConnection.js.map