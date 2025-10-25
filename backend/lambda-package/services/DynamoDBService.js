"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.dynamoDBConnection = exports.getDynamoDBDocumentClient = exports.getDynamoDBClient = exports.checkDynamoDBHealth = exports.getDynamoDBStatus = exports.disconnectDynamoDB = exports.connectDynamoDB = void 0;
const client_dynamodb_1 = require("@aws-sdk/client-dynamodb");
const lib_dynamodb_1 = require("@aws-sdk/lib-dynamodb");
const config_1 = __importDefault(require("../config"));
class DynamoDBConnection {
    constructor() {
        this.client = null;
        this.docClient = null;
        this.isConnected = false;
        this.metrics = {
            connectionTime: 0,
            lastConnected: new Date(),
            operationCount: 0,
            errorCount: 0,
            successRate: '0%',
        };
    }
    static getInstance() {
        if (!DynamoDBConnection.instance) {
            DynamoDBConnection.instance = new DynamoDBConnection();
        }
        return DynamoDBConnection.instance;
    }
    async connect(options = {}) {
        if (this.isConnected && this.client && this.docClient) {
            console.log('📊 DynamoDB already connected');
            return;
        }
        const startTime = Date.now();
        try {
            const clientConfig = {
                region: options.region || config_1.default.AWS_REGION || 'us-east-1',
                maxAttempts: options.maxRetries || 3,
                requestHandler: {
                    requestTimeout: options.timeout || 5000,
                },
            };
            if (options.endpoint || config_1.default.DYNAMODB_ENDPOINT) {
                clientConfig.endpoint = options.endpoint || config_1.default.DYNAMODB_ENDPOINT;
                console.log(`🔧 Using DynamoDB endpoint: ${clientConfig.endpoint}`);
            }
            if (config_1.default.NODE_ENV === 'development' && config_1.default.AWS_ACCESS_KEY_ID) {
                clientConfig.credentials = {
                    accessKeyId: config_1.default.AWS_ACCESS_KEY_ID,
                    secretAccessKey: config_1.default.AWS_SECRET_ACCESS_KEY,
                };
            }
            this.client = new client_dynamodb_1.DynamoDBClient(clientConfig);
            this.docClient = lib_dynamodb_1.DynamoDBDocumentClient.from(this.client, {
                marshallOptions: {
                    convertEmptyValues: false,
                    removeUndefinedValues: true,
                    convertClassInstanceToMap: false,
                },
                unmarshallOptions: {
                    wrapNumbers: false,
                },
            });
            await this.healthCheck();
            this.isConnected = true;
            const connectionTime = Date.now() - startTime;
            this.metrics.connectionTime = connectionTime;
            this.metrics.lastConnected = new Date();
            console.log('✅ DynamoDB connected successfully');
            console.log(`⚡ Connection time: ${connectionTime}ms`);
            console.log(`📍 Region: ${clientConfig.region}`);
        }
        catch (error) {
            this.metrics.errorCount++;
            this.isConnected = false;
            this.client = null;
            this.docClient = null;
            console.error('❌ DynamoDB connection failed:', error);
            throw this.handleError(error, 'Connection failed');
        }
    }
    async disconnect() {
        if (!this.isConnected) {
            return;
        }
        try {
            this.client = null;
            this.docClient = null;
            this.isConnected = false;
            console.log('✅ DynamoDB disconnected successfully');
        }
        catch (error) {
            console.error('❌ Error disconnecting from DynamoDB:', error);
            throw error;
        }
    }
    getClient() {
        if (!this.client) {
            throw new Error('DynamoDB client not initialized. Call connect() first.');
        }
        return this.client;
    }
    getDocumentClient() {
        if (!this.docClient) {
            throw new Error('DynamoDB document client not initialized. Call connect() first.');
        }
        return this.docClient;
    }
    async healthCheck() {
        try {
            if (!this.docClient) {
                return false;
            }
            const command = new lib_dynamodb_1.ScanCommand({
                TableName: 'NonExistentTable',
                Limit: 1,
            });
            try {
                await this.docClient.send(command);
            }
            catch (error) {
                if (error.name === 'ResourceNotFoundException') {
                    return true;
                }
                throw error;
            }
            return true;
        }
        catch (error) {
            console.error('❌ DynamoDB health check failed:', error);
            return false;
        }
    }
    getConnectionStatus() {
        return {
            isConnected: this.isConnected,
            region: config_1.default.AWS_REGION,
            metrics: { ...this.metrics },
        };
    }
    updateMetrics(success) {
        this.metrics.operationCount++;
        if (!success) {
            this.metrics.errorCount++;
        }
        const successCount = this.metrics.operationCount - this.metrics.errorCount;
        this.metrics.successRate = this.metrics.operationCount > 0
            ? ((successCount / this.metrics.operationCount) * 100).toFixed(2) + '%'
            : '0%';
    }
    handleError(error, operation) {
        const dynamoError = error;
        switch (dynamoError.name) {
            case 'ResourceNotFoundException':
                dynamoError.message = `Table not found during ${operation}`;
                dynamoError.statusCode = 404;
                dynamoError.retryable = false;
                break;
            case 'ConditionalCheckFailedException':
                dynamoError.message = `Conditional check failed during ${operation}`;
                dynamoError.statusCode = 400;
                dynamoError.retryable = false;
                break;
            case 'ProvisionedThroughputExceededException':
                dynamoError.message = `Throughput exceeded during ${operation}`;
                dynamoError.statusCode = 400;
                dynamoError.retryable = true;
                break;
            case 'ThrottlingException':
                dynamoError.message = `Request throttled during ${operation}`;
                dynamoError.statusCode = 400;
                dynamoError.retryable = true;
                break;
            case 'ValidationException':
                dynamoError.message = `Validation error during ${operation}: ${dynamoError.message}`;
                dynamoError.statusCode = 400;
                dynamoError.retryable = false;
                break;
            case 'ItemCollectionSizeLimitExceededException':
                dynamoError.message = `Item collection size limit exceeded during ${operation}`;
                dynamoError.statusCode = 400;
                dynamoError.retryable = false;
                break;
            case 'RequestLimitExceeded':
                dynamoError.message = `Request limit exceeded during ${operation}`;
                dynamoError.statusCode = 400;
                dynamoError.retryable = true;
                break;
            default:
                dynamoError.message = `DynamoDB error during ${operation}: ${dynamoError.message}`;
                dynamoError.retryable = false;
        }
        this.updateMetrics(false);
        return dynamoError;
    }
    async get(params) {
        try {
            const command = new lib_dynamodb_1.GetCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'get');
        }
    }
    async put(params) {
        try {
            const command = new lib_dynamodb_1.PutCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'put');
        }
    }
    async update(params) {
        try {
            const command = new lib_dynamodb_1.UpdateCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'update');
        }
    }
    async delete(params) {
        try {
            const command = new lib_dynamodb_1.DeleteCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'delete');
        }
    }
    async query(params) {
        try {
            const command = new lib_dynamodb_1.QueryCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'query');
        }
    }
    async scan(params) {
        try {
            const command = new lib_dynamodb_1.ScanCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'scan');
        }
    }
    async batchGet(params) {
        try {
            const command = new lib_dynamodb_1.BatchGetCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'batchGet');
        }
    }
    async batchWrite(params) {
        try {
            const command = new lib_dynamodb_1.BatchWriteCommand(params);
            const result = await this.getDocumentClient().send(command);
            this.updateMetrics(true);
            return result;
        }
        catch (error) {
            throw this.handleError(error, 'batchWrite');
        }
    }
}
const dynamoConnection = DynamoDBConnection.getInstance();
const connectDynamoDB = (options) => {
    return dynamoConnection.connect(options);
};
exports.connectDynamoDB = connectDynamoDB;
const disconnectDynamoDB = () => {
    return dynamoConnection.disconnect();
};
exports.disconnectDynamoDB = disconnectDynamoDB;
const getDynamoDBStatus = () => {
    return dynamoConnection.getConnectionStatus();
};
exports.getDynamoDBStatus = getDynamoDBStatus;
const checkDynamoDBHealth = () => {
    return dynamoConnection.healthCheck();
};
exports.checkDynamoDBHealth = checkDynamoDBHealth;
const getDynamoDBClient = () => {
    return dynamoConnection.getClient();
};
exports.getDynamoDBClient = getDynamoDBClient;
const getDynamoDBDocumentClient = () => {
    return dynamoConnection.getDocumentClient();
};
exports.getDynamoDBDocumentClient = getDynamoDBDocumentClient;
exports.dynamoDBConnection = dynamoConnection;
exports.default = dynamoConnection;
//# sourceMappingURL=DynamoDBService.js.map