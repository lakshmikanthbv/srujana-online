"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeAlertRule = exports.addAlertRule = exports.getMonitoringStatus = exports.stopMonitoring = exports.startMonitoring = exports.continuousMonitoring = exports.ContinuousMonitoring = void 0;
const client_cloudwatch_1 = require("@aws-sdk/client-cloudwatch");
const healthMonitor_1 = require("./healthMonitor");
class ContinuousMonitoring {
    constructor(config) {
        this.cloudWatchClient = null;
        this.monitoringInterval = null;
        this.alertRules = [];
        this.isRunning = false;
        this.lastHealthStatus = null;
        this.config = config;
        if (this.config.cloudWatch.enabled) {
            this.initializeCloudWatch();
        }
        this.setupDefaultAlertRules();
    }
    static getInstance(config) {
        if (!ContinuousMonitoring.instance) {
            const defaultConfig = {
                enabled: process.env.NODE_ENV === 'production',
                interval: 60000,
                cloudWatch: {
                    enabled: !!(process.env.AWS_REGION &&
                        (process.env.AWS_ACCESS_KEY_ID ||
                            process.env.AWS_LAMBDA_FUNCTION_NAME)),
                    namespace: 'SrujanaOnline/API',
                    region: process.env.AWS_REGION || 'ap-south-1',
                },
                alerts: {
                    enabled: true,
                    thresholds: {
                        errorRate: 0.05,
                        responseTime: 3000,
                        memoryUsage: 0.8,
                    },
                },
                logging: {
                    enabled: true,
                    level: process.env.NODE_ENV === 'production' ? 'warn' : 'info',
                },
            };
            ContinuousMonitoring.instance = new ContinuousMonitoring(config || defaultConfig);
        }
        return ContinuousMonitoring.instance;
    }
    initializeCloudWatch() {
        try {
            this.cloudWatchClient = new client_cloudwatch_1.CloudWatchClient({
                region: this.config.cloudWatch.region,
                credentials: process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
                    ? {
                        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
                    }
                    : undefined,
            });
            this.log('info', 'CloudWatch client initialized');
        }
        catch (error) {
            this.log('error', `Failed to initialize CloudWatch client: ${error}`);
            this.config.cloudWatch.enabled = false;
        }
    }
    setupDefaultAlertRules() {
        this.alertRules = [
            {
                name: 'Database Connection Failed',
                condition: health => health.services.database.status === 'unhealthy',
                severity: 'critical',
                message: 'Database connection is unhealthy',
                cooldown: 300000,
            },
            {
                name: 'High Memory Usage',
                condition: health => health.services.memory.status === 'unhealthy',
                severity: 'warning',
                message: 'Memory usage is critically high',
                cooldown: 600000,
            },
            {
                name: 'AWS Services Degraded',
                condition: health => health.services.aws.status === 'unhealthy',
                severity: 'warning',
                message: 'AWS services are experiencing issues',
                cooldown: 300000,
            },
            {
                name: 'Environment Configuration Issues',
                condition: health => health.services.environment.status === 'unhealthy',
                severity: 'critical',
                message: 'Critical environment variables are missing',
                cooldown: 900000,
            },
            {
                name: 'Overall System Degraded',
                condition: health => health.overall === 'degraded',
                severity: 'warning',
                message: 'System performance is degraded',
                cooldown: 300000,
            },
            {
                name: 'Overall System Unhealthy',
                condition: health => health.overall === 'unhealthy',
                severity: 'critical',
                message: 'System is in an unhealthy state',
                cooldown: 180000,
            },
        ];
    }
    start() {
        if (!this.config.enabled) {
            this.log('info', 'Continuous monitoring is disabled');
            return;
        }
        if (this.isRunning) {
            this.log('warn', 'Continuous monitoring is already running');
            return;
        }
        this.log('info', `Starting continuous monitoring (interval: ${this.config.interval}ms)`);
        this.monitoringInterval = setInterval(async () => {
            await this.performMonitoringCycle();
        }, this.config.interval);
        this.isRunning = true;
        this.performMonitoringCycle();
    }
    stop() {
        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = null;
        }
        this.isRunning = false;
        this.log('info', 'Continuous monitoring stopped');
    }
    async performMonitoringCycle() {
        try {
            const startTime = Date.now();
            const healthStatus = await healthMonitor_1.healthMonitor.performHealthCheck();
            this.lastHealthStatus = healthStatus;
            const monitoringTime = Date.now() - startTime;
            if (this.config.cloudWatch.enabled) {
                await this.sendMetricsToCloudWatch(healthStatus, monitoringTime);
            }
            if (this.config.alerts.enabled) {
                this.checkAlertRules(healthStatus);
            }
            this.logHealthStatus(healthStatus);
        }
        catch (error) {
            this.log('error', `Monitoring cycle failed: ${error}`);
        }
    }
    async sendMetricsToCloudWatch(health, monitoringTime) {
        if (!this.cloudWatchClient) {
            return;
        }
        try {
            const metrics = [
                {
                    MetricName: 'OverallHealth',
                    Value: health.overall === 'healthy'
                        ? 1
                        : health.overall === 'degraded'
                            ? 0.5
                            : 0,
                    Unit: 'None',
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: 'Environment', Value: health.environment },
                        { Name: 'Service', Value: 'Backend' },
                    ],
                },
                {
                    MetricName: 'DatabaseHealth',
                    Value: health.services.database.status === 'healthy' ? 1 : 0,
                    Unit: 'None',
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: 'Environment', Value: health.environment },
                        { Name: 'Service', Value: 'Database' },
                    ],
                },
                {
                    MetricName: 'DatabaseResponseTime',
                    Value: health.services.database.responseTime,
                    Unit: 'Milliseconds',
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: 'Environment', Value: health.environment },
                        { Name: 'Service', Value: 'Database' },
                    ],
                },
                {
                    MetricName: 'AWSServicesHealth',
                    Value: health.services.aws.status === 'healthy' ? 1 : 0,
                    Unit: 'None',
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: 'Environment', Value: health.environment },
                        { Name: 'Service', Value: 'AWS' },
                    ],
                },
                {
                    MetricName: 'MemoryHealth',
                    Value: health.services.memory.status === 'healthy'
                        ? 1
                        : health.services.memory.status === 'degraded'
                            ? 0.5
                            : 0,
                    Unit: 'None',
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: 'Environment', Value: health.environment },
                        { Name: 'Service', Value: 'Memory' },
                    ],
                },
                {
                    MetricName: 'MonitoringCycleTime',
                    Value: monitoringTime,
                    Unit: 'Milliseconds',
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: 'Environment', Value: health.environment },
                        { Name: 'Service', Value: 'Monitoring' },
                    ],
                },
                {
                    MetricName: 'SystemUptime',
                    Value: health.uptime,
                    Unit: 'Seconds',
                    Timestamp: new Date(),
                    Dimensions: [
                        { Name: 'Environment', Value: health.environment },
                        { Name: 'Service', Value: 'Backend' },
                    ],
                },
            ];
            if (health.services.memory.details) {
                const memoryDetails = health.services.memory.details;
                if (memoryDetails.usageRatio) {
                    metrics.push({
                        MetricName: 'MemoryUsageRatio',
                        Value: memoryDetails.usageRatio,
                        Unit: 'Percent',
                        Timestamp: new Date(),
                        Dimensions: [
                            { Name: 'Environment', Value: health.environment },
                            { Name: 'Service', Value: 'Memory' },
                        ],
                    });
                }
            }
            const command = new client_cloudwatch_1.PutMetricDataCommand({
                Namespace: this.config.cloudWatch.namespace,
                MetricData: metrics,
            });
            await this.cloudWatchClient.send(command);
            this.log('debug', `Sent ${metrics.length} metrics to CloudWatch`);
        }
        catch (error) {
            this.log('error', `Failed to send metrics to CloudWatch: ${error}`);
        }
    }
    checkAlertRules(health) {
        const now = Date.now();
        for (const rule of this.alertRules) {
            if (rule.lastTriggered && now - rule.lastTriggered < rule.cooldown) {
                continue;
            }
            if (rule.condition(health)) {
                this.triggerAlert(rule, health);
                rule.lastTriggered = now;
            }
        }
    }
    triggerAlert(rule, health) {
        const alert = {
            rule: rule.name,
            severity: rule.severity,
            message: rule.message,
            timestamp: new Date().toISOString(),
            environment: health.environment,
            healthStatus: health.overall,
            details: {
                database: health.services.database.status,
                aws: health.services.aws.status,
                memory: health.services.memory.status,
                environment: health.services.environment.status,
            },
        };
        this.log(rule.severity === 'critical' ? 'error' : 'warn', `ALERT: ${rule.name} - ${rule.message}`);
        this.sendAlert(alert);
    }
    sendAlert(alert) {
        console.error('🚨 ALERT:', JSON.stringify(alert, null, 2));
    }
    logHealthStatus(health) {
        const logLevel = health.overall === 'healthy'
            ? 'debug'
            : health.overall === 'degraded'
                ? 'warn'
                : 'error';
        this.log(logLevel, `Health check completed: ${health.overall} (${health.summary.healthy}/${health.summary.total} services healthy)`);
        Object.entries(health.services).forEach(([serviceName, service]) => {
            if (service.status !== 'healthy') {
                this.log('warn', `Service ${serviceName} is ${service.status}: ${service.error || 'No details'}`);
            }
        });
    }
    log(level, message) {
        if (!this.config.logging.enabled) {
            return;
        }
        const levels = ['error', 'warn', 'info', 'debug'];
        const currentLevelIndex = levels.indexOf(this.config.logging.level);
        const messageLevelIndex = levels.indexOf(level);
        if (messageLevelIndex <= currentLevelIndex) {
            const timestamp = new Date().toISOString();
            const logMessage = `[${timestamp}] [MONITORING] [${level.toUpperCase()}] ${message}`;
            switch (level) {
                case 'error':
                    console.error(logMessage);
                    break;
                case 'warn':
                    console.warn(logMessage);
                    break;
                case 'debug':
                    console.debug(logMessage);
                    break;
                default:
                    console.log(logMessage);
            }
        }
    }
    getStatus() {
        return {
            isRunning: this.isRunning,
            config: this.config,
            lastHealthStatus: this.lastHealthStatus,
            alertRules: this.alertRules,
        };
    }
    addAlertRule(rule) {
        this.alertRules.push(rule);
        this.log('info', `Added alert rule: ${rule.name}`);
    }
    removeAlertRule(ruleName) {
        const index = this.alertRules.findIndex(rule => rule.name === ruleName);
        if (index !== -1) {
            this.alertRules.splice(index, 1);
            this.log('info', `Removed alert rule: ${ruleName}`);
            return true;
        }
        return false;
    }
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
        if (this.isRunning) {
            this.stop();
            this.start();
        }
        this.log('info', 'Monitoring configuration updated');
    }
}
exports.ContinuousMonitoring = ContinuousMonitoring;
exports.continuousMonitoring = ContinuousMonitoring.getInstance();
const startMonitoring = () => exports.continuousMonitoring.start();
exports.startMonitoring = startMonitoring;
const stopMonitoring = () => exports.continuousMonitoring.stop();
exports.stopMonitoring = stopMonitoring;
const getMonitoringStatus = () => exports.continuousMonitoring.getStatus();
exports.getMonitoringStatus = getMonitoringStatus;
const addAlertRule = (rule) => exports.continuousMonitoring.addAlertRule(rule);
exports.addAlertRule = addAlertRule;
const removeAlertRule = (ruleName) => exports.continuousMonitoring.removeAlertRule(ruleName);
exports.removeAlertRule = removeAlertRule;
//# sourceMappingURL=continuousMonitoring.js.map