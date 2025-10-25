export interface HealthCheckResult {
    status: 'healthy' | 'unhealthy' | 'degraded' | 'unknown';
    timestamp: string;
    responseTime: number;
    error?: string;
    details?: any;
}
export interface SystemHealthStatus {
    overall: 'healthy' | 'unhealthy' | 'degraded' | 'unknown';
    timestamp: string;
    environment: string;
    version: string;
    uptime: number;
    services: {
        database: HealthCheckResult;
        aws: HealthCheckResult;
        memory: HealthCheckResult;
        environment: HealthCheckResult;
    };
    summary: {
        healthy: number;
        unhealthy: number;
        degraded: number;
        total: number;
    };
}
export declare class HealthMonitor {
    private static instance;
    private lastHealthCheck;
    private healthCheckInterval;
    private constructor();
    static getInstance(): HealthMonitor;
    performHealthCheck(): Promise<SystemHealthStatus>;
    private checkDatabaseHealth;
    private checkAWSHealth;
    private checkMemoryHealth;
    private checkEnvironmentHealth;
    getLastHealthCheck(): SystemHealthStatus | null;
    startContinuousMonitoring(intervalMs?: number): void;
    stopContinuousMonitoring(): void;
    isSystemReady(): Promise<boolean>;
    isSystemAlive(): boolean;
}
export declare const healthMonitor: HealthMonitor;
export declare const performHealthCheck: () => Promise<SystemHealthStatus>;
export declare const getLastHealthCheck: () => SystemHealthStatus | null;
export declare const startHealthMonitoring: (intervalMs?: number) => void;
export declare const stopHealthMonitoring: () => void;
export declare const isSystemReady: () => Promise<boolean>;
export declare const isSystemAlive: () => boolean;
