import React, { useState, useEffect } from 'react'
import { runEnvironmentValidation } from '../../utils/environmentValidator'
import Card from '../UI/Card'
import Button from '../UI/Button'

interface ValidationResults {
  overall: {
    isValid: boolean
    errors: string[]
    warnings: string[]
  }
  frontend: {
    isValid: boolean
    errors: string[]
    warnings: string[]
  }
  api: {
    isValid: boolean
    errors: string[]
    warnings: string[]
  }
  pwa: {
    isValid: boolean
    errors: string[]
    warnings: string[]
  }
  browser: {
    isValid: boolean
    errors: string[]
    warnings: string[]
  }
}

const ProductionReadiness: React.FC = () => {
  const [results, setResults] = useState<ValidationResults | null>(null)
  const [loading, setLoading] = useState(false)
  const [lastChecked, setLastChecked] = useState<Date | null>(null)

  const runValidation = async () => {
    setLoading(true)
    try {
      const validationResults = await runEnvironmentValidation()
      setResults(validationResults)
      setLastChecked(new Date())
    } catch (error) {
      console.error('Validation failed:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // Run validation on component mount
    runValidation()
  }, [])

  const getStatusIcon = (isValid: boolean) => {
    return isValid ? (
      <svg
        className="w-5 h-5 text-green-500"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M5 13l4 4L19 7"
        />
      </svg>
    ) : (
      <svg
        className="w-5 h-5 text-red-500"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M6 18L18 6M6 6l12 12"
        />
      </svg>
    )
  }

  const getStatusColor = (isValid: boolean) => {
    return isValid ? 'text-green-600' : 'text-red-600'
  }

  if (!results) {
    return (
      <Card>
        <div className="p-6 text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p>Running production readiness check...</p>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Overall Status */}
      <Card>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900">
              Production Readiness Check
            </h2>
            <Button
              onClick={runValidation}
              disabled={loading}
              size="sm"
              variant="outline"
            >
              {loading ? 'Checking...' : 'Refresh'}
            </Button>
          </div>

          <div
            className={`flex items-center gap-3 p-4 rounded-lg ${
              results.overall.isValid ? 'bg-green-50' : 'bg-red-50'
            }`}
          >
            {getStatusIcon(results.overall.isValid)}
            <div>
              <h3
                className={`font-semibold ${getStatusColor(results.overall.isValid)}`}
              >
                {results.overall.isValid
                  ? 'Ready for Production'
                  : 'Issues Found'}
              </h3>
              <p className="text-sm text-gray-600">
                {results.overall.errors.length} errors,{' '}
                {results.overall.warnings.length} warnings
              </p>
            </div>
          </div>

          {lastChecked && (
            <p className="text-xs text-gray-500 mt-2">
              Last checked: {lastChecked.toLocaleString()}
            </p>
          )}
        </div>
      </Card>

      {/* Detailed Results */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Frontend Validation */}
        <Card>
          <div className="p-4">
            <div className="flex items-center gap-2 mb-3">
              {getStatusIcon(results.frontend.isValid)}
              <h3 className="font-semibold">Frontend Configuration</h3>
            </div>

            {results.frontend.errors.length > 0 && (
              <div className="mb-3">
                <h4 className="text-sm font-medium text-red-600 mb-1">
                  Errors:
                </h4>
                <ul className="text-sm text-red-600 space-y-1">
                  {results.frontend.errors.map((error, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-red-500 mt-0.5">•</span>
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.frontend.warnings.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-yellow-600 mb-1">
                  Warnings:
                </h4>
                <ul className="text-sm text-yellow-600 space-y-1">
                  {results.frontend.warnings.map((warning, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-yellow-500 mt-0.5">•</span>
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.frontend.isValid &&
              results.frontend.warnings.length === 0 && (
                <p className="text-sm text-green-600">All checks passed</p>
              )}
          </div>
        </Card>

        {/* API Validation */}
        <Card>
          <div className="p-4">
            <div className="flex items-center gap-2 mb-3">
              {getStatusIcon(results.api.isValid)}
              <h3 className="font-semibold">API Connectivity</h3>
            </div>

            {results.api.errors.length > 0 && (
              <div className="mb-3">
                <h4 className="text-sm font-medium text-red-600 mb-1">
                  Errors:
                </h4>
                <ul className="text-sm text-red-600 space-y-1">
                  {results.api.errors.map((error, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-red-500 mt-0.5">•</span>
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.api.warnings.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-yellow-600 mb-1">
                  Warnings:
                </h4>
                <ul className="text-sm text-yellow-600 space-y-1">
                  {results.api.warnings.map((warning, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-yellow-500 mt-0.5">•</span>
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.api.isValid && results.api.warnings.length === 0 && (
              <p className="text-sm text-green-600">
                API connectivity verified
              </p>
            )}
          </div>
        </Card>

        {/* PWA Validation */}
        <Card>
          <div className="p-4">
            <div className="flex items-center gap-2 mb-3">
              {getStatusIcon(results.pwa.isValid)}
              <h3 className="font-semibold">PWA Features</h3>
            </div>

            {results.pwa.errors.length > 0 && (
              <div className="mb-3">
                <h4 className="text-sm font-medium text-red-600 mb-1">
                  Errors:
                </h4>
                <ul className="text-sm text-red-600 space-y-1">
                  {results.pwa.errors.map((error, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-red-500 mt-0.5">•</span>
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.pwa.warnings.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-yellow-600 mb-1">
                  Warnings:
                </h4>
                <ul className="text-sm text-yellow-600 space-y-1">
                  {results.pwa.warnings.map((warning, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-yellow-500 mt-0.5">•</span>
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.pwa.isValid && results.pwa.warnings.length === 0 && (
              <p className="text-sm text-green-600">PWA features ready</p>
            )}
          </div>
        </Card>

        {/* Browser Compatibility */}
        <Card>
          <div className="p-4">
            <div className="flex items-center gap-2 mb-3">
              {getStatusIcon(results.browser.isValid)}
              <h3 className="font-semibold">Browser Compatibility</h3>
            </div>

            {results.browser.errors.length > 0 && (
              <div className="mb-3">
                <h4 className="text-sm font-medium text-red-600 mb-1">
                  Errors:
                </h4>
                <ul className="text-sm text-red-600 space-y-1">
                  {results.browser.errors.map((error, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-red-500 mt-0.5">•</span>
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.browser.warnings.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-yellow-600 mb-1">
                  Warnings:
                </h4>
                <ul className="text-sm text-yellow-600 space-y-1">
                  {results.browser.warnings.map((warning, index) => (
                    <li key={index} className="flex items-start gap-1">
                      <span className="text-yellow-500 mt-0.5">•</span>
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {results.browser.isValid &&
              results.browser.warnings.length === 0 && (
                <p className="text-sm text-green-600">
                  Browser fully compatible
                </p>
              )}
          </div>
        </Card>
      </div>

      {/* Environment Info */}
      <Card>
        <div className="p-4">
          <h3 className="font-semibold mb-3">Environment Information</h3>
          <div className="grid gap-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Mode:</span>
              <span className="font-mono">{import.meta.env.MODE}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Production:</span>
              <span className="font-mono">
                {import.meta.env.PROD ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">API URL:</span>
              <span className="font-mono text-xs">
                {import.meta.env.VITE_API_BASE_URL || 'Not set'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">App Version:</span>
              <span className="font-mono">
                {import.meta.env.VITE_APP_VERSION || 'Not set'}
              </span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  )
}

export default ProductionReadiness
