interface ValidationResult {
    isValid: boolean;
    errors: string[];
    warnings: string[];
}
export declare const validateBackendEnvironment: () => ValidationResult;
export declare const validateDatabaseConnectivity: () => Promise<ValidationResult>;
export declare const validateAWSConnectivity: () => Promise<ValidationResult>;
export declare const runBackendValidation: () => Promise<{
    overall: ValidationResult;
    environment: ValidationResult;
    database: ValidationResult;
    aws: ValidationResult;
}>;
export declare const getBackendEnvironmentInfo: () => {
    nodeEnv: string | undefined;
    nodeVersion: string;
    platform: NodeJS.Platform;
    arch: NodeJS.Architecture;
    port: string | undefined;
    mongoUri: string;
    jwtSecret: string;
    corsOrigin: string | undefined;
    awsRegion: string | undefined;
    s3Bucket: string | undefined;
    hasAwsCredentials: boolean;
    uptime: number;
    memoryUsage: NodeJS.MemoryUsage;
    cpuUsage: NodeJS.CpuUsage;
};
export {};
