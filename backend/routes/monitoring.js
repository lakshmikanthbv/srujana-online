"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const continuousMonitoring_1 = require("../utils/continuousMonitoring");
const healthMonitor_1 = require("../utils/healthMonitor");
const router = (0, express_1.Router)();
router.get('/status', (_req, res) => {
    try {
        const status = (0, continuousMonitoring_1.getMonitoringStatus)();
        res.json({
            success: true,
            data: status,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error
                ? error.message
                : 'Failed to get monitoring status',
            timestamp: new Date().toISOString(),
        });
    }
});
router.post('/start', (_req, res) => {
    try {
        continuousMonitoring_1.continuousMonitoring.start();
        res.json({
            success: true,
            message: 'Continuous monitoring started',
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to start monitoring',
            timestamp: new Date().toISOString(),
        });
    }
});
router.post('/stop', (_req, res) => {
    try {
        continuousMonitoring_1.continuousMonitoring.stop();
        res.json({
            success: true,
            message: 'Continuous monitoring stopped',
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to stop monitoring',
            timestamp: new Date().toISOString(),
        });
    }
});
router.get('/metrics', async (_req, res) => {
    try {
        const healthStatus = await healthMonitor_1.healthMonitor.performHealthCheck();
        const monitoringStatus = (0, continuousMonitoring_1.getMonitoringStatus)();
        const metrics = {
            health: healthStatus,
            monitoring: {
                isRunning: monitoringStatus.isRunning,
                lastCheck: monitoringStatus.lastHealthStatus?.timestamp,
                alertRulesCount: monitoringStatus.alertRules.length,
            },
            system: {
                uptime: process.uptime(),
                memory: process.memoryUsage(),
                cpu: process.cpuUsage(),
                nodeVersion: process.version,
                environment: process.env.NODE_ENV,
            },
        };
        res.json({
            success: true,
            data: metrics,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to get metrics',
            timestamp: new Date().toISOString(),
        });
    }
});
router.get('/alerts', (_req, res) => {
    try {
        const status = (0, continuousMonitoring_1.getMonitoringStatus)();
        res.json({
            success: true,
            data: {
                rules: status.alertRules,
                enabled: status.config.alerts.enabled,
                thresholds: status.config.alerts.thresholds,
            },
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to get alert rules',
            timestamp: new Date().toISOString(),
        });
    }
});
router.post('/alerts', (req, res) => {
    try {
        const { name, condition, severity, message, cooldown } = req.body;
        if (!name || !condition || !severity || !message) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: name, condition, severity, message',
                timestamp: new Date().toISOString(),
            });
        }
        const predefinedConditions = {
            database_unhealthy: health => health.services.database.status === 'unhealthy',
            memory_high: health => health.services.memory.status === 'unhealthy',
            aws_degraded: health => health.services.aws.status === 'unhealthy',
            overall_degraded: health => health.overall === 'degraded',
            overall_unhealthy: health => health.overall === 'unhealthy',
        };
        if (!predefinedConditions[condition]) {
            return res.status(400).json({
                success: false,
                error: 'Invalid condition. Available conditions: ' +
                    Object.keys(predefinedConditions).join(', '),
                timestamp: new Date().toISOString(),
            });
        }
        const alertRule = {
            name,
            condition: predefinedConditions[condition],
            severity,
            message,
            cooldown: cooldown || 300000,
        };
        continuousMonitoring_1.continuousMonitoring.addAlertRule(alertRule);
        return res.json({
            success: true,
            message: 'Alert rule added successfully',
            data: { name, severity, message, cooldown },
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to add alert rule',
            timestamp: new Date().toISOString(),
        });
    }
});
router.delete('/alerts/:name', (req, res) => {
    try {
        const { name } = req.params;
        if (!name) {
            return res.status(400).json({
                success: false,
                error: 'Alert rule name is required',
                timestamp: new Date().toISOString(),
            });
        }
        const removed = continuousMonitoring_1.continuousMonitoring.removeAlertRule(name);
        if (removed) {
            return res.json({
                success: true,
                message: 'Alert rule removed successfully',
                timestamp: new Date().toISOString(),
            });
        }
        else {
            return res.status(404).json({
                success: false,
                error: 'Alert rule not found',
                timestamp: new Date().toISOString(),
            });
        }
    }
    catch (error) {
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to remove alert rule',
            timestamp: new Date().toISOString(),
        });
    }
});
router.put('/config', (req, res) => {
    try {
        const { interval, alerts, logging, cloudWatch } = req.body;
        const configUpdate = {};
        if (interval && typeof interval === 'number' && interval >= 10000) {
            configUpdate.interval = interval;
        }
        if (alerts && typeof alerts === 'object') {
            configUpdate.alerts = alerts;
        }
        if (logging && typeof logging === 'object') {
            configUpdate.logging = logging;
        }
        if (cloudWatch && typeof cloudWatch === 'object') {
            configUpdate.cloudWatch = cloudWatch;
        }
        if (Object.keys(configUpdate).length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No valid configuration updates provided',
                timestamp: new Date().toISOString(),
            });
        }
        continuousMonitoring_1.continuousMonitoring.updateConfig(configUpdate);
        return res.json({
            success: true,
            message: 'Monitoring configuration updated successfully',
            data: configUpdate,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        return res.status(500).json({
            success: false,
            error: error instanceof Error
                ? error.message
                : 'Failed to update configuration',
            timestamp: new Date().toISOString(),
        });
    }
});
router.get('/dashboard', async (_req, res) => {
    try {
        const healthStatus = await healthMonitor_1.healthMonitor.performHealthCheck();
        const monitoringStatus = (0, continuousMonitoring_1.getMonitoringStatus)();
        const dashboard = {
            overview: {
                status: healthStatus.overall,
                uptime: process.uptime(),
                environment: healthStatus.environment,
                version: healthStatus.version,
                lastCheck: healthStatus.timestamp,
            },
            services: {
                database: {
                    status: healthStatus.services.database.status,
                    responseTime: healthStatus.services.database.responseTime,
                    error: healthStatus.services.database.error,
                },
                aws: {
                    status: healthStatus.services.aws.status,
                    responseTime: healthStatus.services.aws.responseTime,
                    error: healthStatus.services.aws.error,
                },
                memory: {
                    status: healthStatus.services.memory.status,
                    usage: healthStatus.services.memory.details,
                    error: healthStatus.services.memory.error,
                },
                environment: {
                    status: healthStatus.services.environment.status,
                    details: healthStatus.services.environment.details,
                    error: healthStatus.services.environment.error,
                },
            },
            monitoring: {
                isRunning: monitoringStatus.isRunning,
                interval: monitoringStatus.config.interval,
                alertsEnabled: monitoringStatus.config.alerts.enabled,
                cloudWatchEnabled: monitoringStatus.config.cloudWatch.enabled,
                activeAlerts: monitoringStatus.alertRules.filter(rule => rule.lastTriggered &&
                    Date.now() - rule.lastTriggered < rule.cooldown).length,
            },
            summary: healthStatus.summary,
        };
        res.json({
            success: true,
            data: dashboard,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to get dashboard data',
            timestamp: new Date().toISOString(),
        });
    }
});
exports.default = router;
//# sourceMappingURL=monitoring.js.map