import {
  CloudWatchClient,
  MetricDatum,
  PutMetricDataCommand,
} from '@aws-sdk/client-cloudwatch'
import { healthMonitor, SystemHealthStatus } from './healthMonitor'

export interface MonitoringConfig {
  enabled: boolean
  interval: number // in milliseconds
  cloudWatch: {
    enabled: boolean
    namespace: string
    region: string
  }
  alerts: {
    enabled: boolean
    thresholds: {
      errorRate: number
      responseTime: number
      memoryUsage: number
    }
  }
  logging: {
    enabled: boolean
    level: 'error' | 'warn' | 'info' | 'debug'
  }
}

export interface AlertRule {
  name: string
  condition: (health: SystemHealthStatus) => boolean
  severity: 'critical' | 'warning' | 'info'
  message: string
  cooldown: number // in milliseconds
  lastTriggered?: number
}

export class ContinuousMonitoring {
  private static instance: ContinuousMonitoring
  private config: MonitoringConfig
  private cloudWatchClient: CloudWatchClient | null = null
  private monitoringInterval: NodeJS.Timeout | null = null
  private alertRules: AlertRule[] = []
  private isRunning: boolean = false
  private lastHealthStatus: SystemHealthStatus | null = null

  private constructor(config: MonitoringConfig) {
    this.config = config

    if (this.config.cloudWatch.enabled) {
      this.initializeCloudWatch()
    }

    this.setupDefaultAlertRules()
  }

  public static getInstance(config?: MonitoringConfig): ContinuousMonitoring {
    if (!ContinuousMonitoring.instance) {
      const defaultConfig: MonitoringConfig = {
        enabled: process.env.NODE_ENV === 'production',
        interval: 60000, // 1 minute
        cloudWatch: {
          enabled: !!(
            process.env.AWS_REGION &&
            (process.env.AWS_ACCESS_KEY_ID ||
              process.env.AWS_LAMBDA_FUNCTION_NAME)
          ),
          namespace: 'SrujanaOnline/API',
          region: process.env.AWS_REGION || 'ap-south-1',
        },
        alerts: {
          enabled: true,
          thresholds: {
            errorRate: 0.05, // 5%
            responseTime: 3000, // 3 seconds
            memoryUsage: 0.8, // 80%
          },
        },
        logging: {
          enabled: true,
          level: process.env.NODE_ENV === 'production' ? 'warn' : 'info',
        },
      }

      ContinuousMonitoring.instance = new ContinuousMonitoring(
        config || defaultConfig
      )
    }
    return ContinuousMonitoring.instance
  }

  private initializeCloudWatch(): void {
    try {
      this.cloudWatchClient = new CloudWatchClient({
        region: this.config.cloudWatch.region,
        credentials:
          process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
            ? {
                accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
              }
            : undefined,
      })

      this.log('info', 'CloudWatch client initialized')
    } catch (error) {
      this.log('error', `Failed to initialize CloudWatch client: ${error}`)
      this.config.cloudWatch.enabled = false
    }
  }

  private setupDefaultAlertRules(): void {
    this.alertRules = [
      {
        name: 'Database Connection Failed',
        condition: health => health.services.database.status === 'unhealthy',
        severity: 'critical',
        message: 'Database connection is unhealthy',
        cooldown: 300000, // 5 minutes
      },
      {
        name: 'High Memory Usage',
        condition: health => health.services.memory.status === 'unhealthy',
        severity: 'warning',
        message: 'Memory usage is critically high',
        cooldown: 600000, // 10 minutes
      },
      {
        name: 'AWS Services Degraded',
        condition: health => health.services.aws.status === 'unhealthy',
        severity: 'warning',
        message: 'AWS services are experiencing issues',
        cooldown: 300000, // 5 minutes
      },
      {
        name: 'Environment Configuration Issues',
        condition: health => health.services.environment.status === 'unhealthy',
        severity: 'critical',
        message: 'Critical environment variables are missing',
        cooldown: 900000, // 15 minutes
      },
      {
        name: 'Overall System Degraded',
        condition: health => health.overall === 'degraded',
        severity: 'warning',
        message: 'System performance is degraded',
        cooldown: 300000, // 5 minutes
      },
      {
        name: 'Overall System Unhealthy',
        condition: health => health.overall === 'unhealthy',
        severity: 'critical',
        message: 'System is in an unhealthy state',
        cooldown: 180000, // 3 minutes
      },
    ]
  }

  public start(): void {
    if (!this.config.enabled) {
      this.log('info', 'Continuous monitoring is disabled')
      return
    }

    if (this.isRunning) {
      this.log('warn', 'Continuous monitoring is already running')
      return
    }

    this.log(
      'info',
      `Starting continuous monitoring (interval: ${this.config.interval}ms)`
    )

    this.monitoringInterval = setInterval(async () => {
      await this.performMonitoringCycle()
    }, this.config.interval)

    this.isRunning = true

    // Perform initial health check
    this.performMonitoringCycle()
  }

  public stop(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval)
      this.monitoringInterval = null
    }

    this.isRunning = false
    this.log('info', 'Continuous monitoring stopped')
  }

  private async performMonitoringCycle(): Promise<void> {
    try {
      const startTime = Date.now()

      // Get current health status
      const healthStatus = await healthMonitor.performHealthCheck()
      this.lastHealthStatus = healthStatus

      const monitoringTime = Date.now() - startTime

      // Send metrics to CloudWatch
      if (this.config.cloudWatch.enabled) {
        await this.sendMetricsToCloudWatch(healthStatus, monitoringTime)
      }

      // Check alert rules
      if (this.config.alerts.enabled) {
        this.checkAlertRules(healthStatus)
      }

      // Log health status
      this.logHealthStatus(healthStatus)
    } catch (error) {
      this.log('error', `Monitoring cycle failed: ${error}`)
    }
  }

  private async sendMetricsToCloudWatch(
    health: SystemHealthStatus,
    monitoringTime: number
  ): Promise<void> {
    if (!this.cloudWatchClient) {
      return
    }

    try {
      const metrics: MetricDatum[] = [
        {
          MetricName: 'OverallHealth',
          Value:
            health.overall === 'healthy'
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
          Value:
            health.services.memory.status === 'healthy'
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
      ]

      // Add memory usage metrics if available
      if (health.services.memory.details) {
        const memoryDetails = health.services.memory.details as any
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
          })
        }
      }

      const command = new PutMetricDataCommand({
        Namespace: this.config.cloudWatch.namespace,
        MetricData: metrics,
      })

      await this.cloudWatchClient.send(command)
      this.log('debug', `Sent ${metrics.length} metrics to CloudWatch`)
    } catch (error) {
      this.log('error', `Failed to send metrics to CloudWatch: ${error}`)
    }
  }

  private checkAlertRules(health: SystemHealthStatus): void {
    const now = Date.now()

    for (const rule of this.alertRules) {
      // Check cooldown period
      if (rule.lastTriggered && now - rule.lastTriggered < rule.cooldown) {
        continue
      }

      // Check condition
      if (rule.condition(health)) {
        this.triggerAlert(rule, health)
        rule.lastTriggered = now
      }
    }
  }

  private triggerAlert(rule: AlertRule, health: SystemHealthStatus): void {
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
    }

    // Log the alert
    this.log(
      rule.severity === 'critical' ? 'error' : 'warn',
      `ALERT: ${rule.name} - ${rule.message}`
    )

    // Here you could integrate with external alerting systems
    // For example: Slack, PagerDuty, email, etc.
    this.sendAlert(alert)
  }

  private sendAlert(alert: any): void {
    // This is where you would integrate with your alerting system
    // For now, we'll just log it
    console.error('🚨 ALERT:', JSON.stringify(alert, null, 2))

    // Example integrations you could add:
    // - Send to Slack webhook
    // - Send email notification
    // - Send to PagerDuty
    // - Write to external logging service
  }

  private logHealthStatus(health: SystemHealthStatus): void {
    const logLevel =
      health.overall === 'healthy'
        ? 'debug'
        : health.overall === 'degraded'
          ? 'warn'
          : 'error'

    this.log(
      logLevel,
      `Health check completed: ${health.overall} (${health.summary.healthy}/${health.summary.total} services healthy)`
    )

    // Log details for unhealthy services
    Object.entries(health.services).forEach(([serviceName, service]) => {
      if (service.status !== 'healthy') {
        this.log(
          'warn',
          `Service ${serviceName} is ${service.status}: ${service.error || 'No details'}`
        )
      }
    })
  }

  private log(level: string, message: string): void {
    if (!this.config.logging.enabled) {
      return
    }

    const levels = ['error', 'warn', 'info', 'debug']
    const currentLevelIndex = levels.indexOf(this.config.logging.level)
    const messageLevelIndex = levels.indexOf(level)

    if (messageLevelIndex <= currentLevelIndex) {
      const timestamp = new Date().toISOString()
      const logMessage = `[${timestamp}] [MONITORING] [${level.toUpperCase()}] ${message}`

      switch (level) {
        case 'error':
          console.error(logMessage)
          break
        case 'warn':
          console.warn(logMessage)
          break
        case 'debug':
          console.debug(logMessage)
          break
        default:
          console.log(logMessage)
      }
    }
  }

  public getStatus(): {
    isRunning: boolean
    config: MonitoringConfig
    lastHealthStatus: SystemHealthStatus | null
    alertRules: AlertRule[]
  } {
    return {
      isRunning: this.isRunning,
      config: this.config,
      lastHealthStatus: this.lastHealthStatus,
      alertRules: this.alertRules,
    }
  }

  public addAlertRule(rule: AlertRule): void {
    this.alertRules.push(rule)
    this.log('info', `Added alert rule: ${rule.name}`)
  }

  public removeAlertRule(ruleName: string): boolean {
    const index = this.alertRules.findIndex(rule => rule.name === ruleName)
    if (index !== -1) {
      this.alertRules.splice(index, 1)
      this.log('info', `Removed alert rule: ${ruleName}`)
      return true
    }
    return false
  }

  public updateConfig(newConfig: Partial<MonitoringConfig>): void {
    this.config = { ...this.config, ...newConfig }

    if (this.isRunning) {
      this.stop()
      this.start()
    }

    this.log('info', 'Monitoring configuration updated')
  }
}

// Export singleton instance
export const continuousMonitoring = ContinuousMonitoring.getInstance()

// Export utility functions
export const startMonitoring = () => continuousMonitoring.start()
export const stopMonitoring = () => continuousMonitoring.stop()
export const getMonitoringStatus = () => continuousMonitoring.getStatus()
export const addAlertRule = (rule: AlertRule) =>
  continuousMonitoring.addAlertRule(rule)
export const removeAlertRule = (ruleName: string) =>
  continuousMonitoring.removeAlertRule(ruleName)
