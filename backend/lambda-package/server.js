"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = __importDefault(require("./app"));
const config_1 = __importDefault(require("./config"));
const DynamoDBService_1 = require("./services/DynamoDBService");
const continuousMonitoring_1 = require("./utils/continuousMonitoring");
const startServer = async () => {
    try {
        await (0, DynamoDBService_1.connectDynamoDB)();
        (0, continuousMonitoring_1.startMonitoring)();
        const server = app_1.default.listen(config_1.default.PORT, () => {
            console.log(`🚀 Server running on port ${config_1.default.PORT}`);
            console.log(`📊 Environment: ${config_1.default.NODE_ENV}`);
            console.log(`🔗 API URL: http://localhost:${config_1.default.PORT}/api`);
            console.log(`❤️  Health check: http://localhost:${config_1.default.PORT}/health`);
            console.log(`🏥 Monitoring: http://localhost:${config_1.default.PORT}/api/monitoring`);
        });
        const gracefulShutdown = (signal) => {
            console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
            server.close(() => {
                console.log('✅ HTTP server closed');
                process.exit(0);
            });
            setTimeout(() => {
                console.log('⚠️  Forcing shutdown after timeout');
                process.exit(1);
            }, 10000);
        };
        process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
        process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    }
    catch (error) {
        console.error('❌ Failed to start server:', error);
        process.exit(1);
    }
};
process.on('unhandledRejection', (reason, promise) => {
    console.error('🚨 Unhandled Rejection at:', promise, 'reason:', reason);
    process.exit(1);
});
process.on('uncaughtException', (error) => {
    console.error('🚨 Uncaught Exception:', error);
    process.exit(1);
});
startServer();
//# sourceMappingURL=server.js.map