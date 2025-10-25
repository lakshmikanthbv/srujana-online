import { SystemHealthStatus } from './healthMonitor';
export interface MonitoringConfig {
    enabled: boolean;
    interval: number;
    cloudWatch: {
        enabled: boolean;
        namespace: string;
        region: string;
    };
    alerts: {
        enabled: boolean;
        thresholds: {
            errorRate: number;
            responseTime: number;
            memoryUsage: number;
        };
    };
    logging: {
        enabled: boolean;
        level: 'error' | 'warn' | 'info' | 'debug';
    };
}
export interface AlertRule {
    name: string;
    condition: (health: SystemHealthStatus) => boolean;
    severity: 'critical' | 'warning' | 'info';
    message: string;
    cooldown: number;
    lastTriggered?: number;
}
export declare class ContinuousMonitoring {
    private static instance;
    private config;
    private cloudWatchClient;
    private monitoringInterval;
    private alertRules;
    private isRunning;
    private lastHealthStatus;
    private constructor();
    static getInstance(config?: MonitoringConfig): ContinuousMonitoring;
    private initializeCloudWatch;
    private setupDefaultAlertRules;
    start(): void;
    stop(): void;
    private performMonitoringCycle;
    private sendMetricsToCloudWatch;
    private checkAlertRules;
    private triggerAlert;
    private sendAlert;
    private logHealthStatus;
    private log;
    getStatus(): {
        isRunning: boolean;
        config: MonitoringConfig;
        lastHealthStatus: SystemHealthStatus | null;
        alertRules: AlertRule[];
    };
    addAlertRule(rule: AlertRule): void;
    removeAlertRule(ruleName: string): boolean;
    updateConfig(newConfig: Partial<MonitoringConfig>): void;
}
export declare const continuousMonitoring: ContinuousMonitoring;
export declare const startMonitoring: () => void;
export declare const stopMonitoring: () => void;
export declare const getMonitoringStatus: () => {
    isRunning: boolean;
    config: MonitoringConfig;
    lastHealthStatus: SystemHealthStatus | null;
    alertRules: AlertRule[];
};
export declare const addAlertRule: (rule: AlertRule) => void;
export declare const removeAlertRule: (ruleName: string) => boolean;
