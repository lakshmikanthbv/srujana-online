// Simplified environment configuration for single production environment

interface EnvironmentConfig {
  apiBaseUrl: string
  appName: string
  appVersion: string
  environment: 'production'
  enableDevTools: boolean
  enableAnalytics: boolean
}

const getEnvironmentConfig = (): EnvironmentConfig => {
  return {
    apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'https://uo5xitzt09.execute-api.ap-south-1.amazonaws.com/prod/api',
    appName: import.meta.env.VITE_APP_NAME || 'Srujana Online',
    appVersion: import.meta.env.VITE_APP_VERSION || '1.0.0',
    environment: 'production',
    enableDevTools: false,
    enableAnalytics: true,
  }
}

export const config = getEnvironmentConfig()

// Validate required environment variables
export const validateEnvironment = (): void => {
  // Only validate in browser environment, not during build
  if (typeof window === 'undefined') {
    return
  }

  const apiUrl = import.meta.env.VITE_API_BASE_URL

  // Basic API URL validation
  if (apiUrl && !apiUrl.match(/^https?:\/\/.+/)) {
    console.warn('Invalid API base URL format:', apiUrl)
  }

  // Production-specific validations
  if (apiUrl && (apiUrl.includes('localhost') || apiUrl.includes('127.0.0.1'))) {
    console.warn('Production build is using localhost API URL')
  }

  if (apiUrl && apiUrl.includes('your-api-gateway-id')) {
    console.warn('API URL appears to be a placeholder - please update with actual AWS API Gateway URL')
  }
}

// Call validation only in browser environment
if (typeof window !== 'undefined') {
  validateEnvironment()
}
