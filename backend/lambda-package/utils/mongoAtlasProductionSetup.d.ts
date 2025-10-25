export interface AtlasClusterInfo {
    clusterName: string;
    region: string;
    tier: string;
    version: string;
    storageSize: number;
    maxConnections: number;
    currentConnections: number;
    replicationFactor: number;
}
export interface AtlasConnectionConfig {
    uri: string;
    isValid: boolean;
    hasSSL: boolean;
    hasRetryWrites: boolean;
    hasWriteConcern: boolean;
    databaseName: string;
    clusterName: string;
    region: string;
}
export interface ProductionReadinessCheck {
    ipWhitelistConfigured: boolean;
    connectionStringValid: boolean;
    authenticationWorking: boolean;
    sufficientResources: boolean;
    backupsEnabled: boolean;
    monitoringEnabled: boolean;
    overallReady: boolean;
    recommendations: string[];
    warnings: string[];
}
export declare class MongoAtlasProductionSetup {
    private connectionUri;
    private testTimeout;
    constructor(connectionUri?: string);
    parseConnectionString(): AtlasConnectionConfig;
    testConnection(): Promise<{
        success: boolean;
        connectionTime: number;
        clusterInfo?: AtlasClusterInfo;
        error?: string;
    }>;
    private getClusterInfo;
    private determineTierFromStats;
    verifyIPWhitelist(): Promise<{
        isConfigured: boolean;
        recommendations: string[];
        warnings: string[];
    }>;
    checkResourceSufficiency(expectedUsers?: number, expectedConcurrent?: number): Promise<{
        sufficient: boolean;
        currentTier: string;
        recommendations: string[];
        warnings: string[];
    }>;
    runProductionReadinessCheck(): Promise<ProductionReadinessCheck>;
    generateProductionConfig(): {
        connectionString: string;
        environmentVariables: Record<string, string>;
        atlasSettings: string[];
    };
}
export default MongoAtlasProductionSetup;
