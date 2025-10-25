import { CheckCircle, Clock, Download, Play, XCircle } from 'lucide-react'
import React, { useState } from 'react'
import {
    generateAdminTestReport,
    runAdminUiFixesTests,
} from '../../utils/adminUiFixesTests'
import {
    generateTestReport,
    runIntegrationTests,
} from '../../utils/integrationTester'

interface AdminTestSuite {
  name: string
  tests: any[]
  passed: boolean
  duration: number
}

interface IntegrationTestSuite {
  name: string
  tests: any[]
  passed: boolean
  duration: number
}

interface IntegrationTesterProps {
  adminToken?: string
}

export const IntegrationTester: React.FC<IntegrationTesterProps> = ({
  adminToken,
}) => {
  const [isRunning, setIsRunning] = useState(false)
  const [adminTestResults, setAdminTestResults] = useState<AdminTestSuite[]>([])
  const [generalTestResults, setGeneralTestResults] = useState<
    IntegrationTestSuite[]
  >([])
  const [activeTab, setActiveTab] = useState<'admin' | 'general'>('admin')

  const runAdminTests = async () => {
    setIsRunning(true)
    try {
      const results = await runAdminUiFixesTests(adminToken)
      setAdminTestResults(results)
    } catch (error) {
      console.error('Failed to run admin tests:', error)
    } finally {
      setIsRunning(false)
    }
  }

  const runGeneralTests = async () => {
    setIsRunning(true)
    try {
      const results = await runIntegrationTests()
      setGeneralTestResults(results)
    } catch (error) {
      console.error('Failed to run general tests:', error)
    } finally {
      setIsRunning(false)
    }
  }

  const downloadReport = (type: 'admin' | 'general') => {
    let report: string
    let filename: string

    if (type === 'admin') {
      report = generateAdminTestReport(adminTestResults)
      filename = `admin-ui-fixes-test-report-${new Date().toISOString().split('T')[0]}.md`
    } else {
      report = generateTestReport(generalTestResults)
      filename = `integration-test-report-${new Date().toISOString().split('T')[0]}.md`
    }

    const blob = new Blob([report], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const getStatusIcon = (passed: boolean) => {
    return passed ? (
      <CheckCircle className="w-4 h-4 text-green-500" />
    ) : (
      <XCircle className="w-4 h-4 text-red-500" />
    )
  }

  const calculateStats = (
    suites: (AdminTestSuite | IntegrationTestSuite)[]
  ) => {
    const totalTests = suites.reduce(
      (sum, suite) => sum + suite.tests.length,
      0
    )
    const passedTests = suites.reduce(
      (sum, suite) => sum + suite.tests.filter(t => t.passed).length,
      0
    )
    const totalDuration = suites.reduce((sum, suite) => sum + suite.duration, 0)

    return { totalTests, passedTests, totalDuration }
  }

  const adminStats = calculateStats(adminTestResults)
  const generalStats = calculateStats(generalTestResults)

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-gray-900">
          Integration Testing
        </h2>
        <div className="flex space-x-2">
          <button
            onClick={() => setActiveTab('admin')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'admin'
                ? 'bg-blue-100 text-blue-700'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Admin UI Fixes
          </button>
          <button
            onClick={() => setActiveTab('general')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'general'
                ? 'bg-blue-100 text-blue-700'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            General Integration
          </button>
        </div>
      </div>

      {activeTab === 'admin' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-medium text-gray-900">
                Admin UI Fixes Tests
              </h3>
              <p className="text-sm text-gray-600">
                Tests label consistency, song visibility, and dynamic category
                filtering
              </p>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={runAdminTests}
                disabled={isRunning}
                className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isRunning ? (
                  <Clock className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{isRunning ? 'Running...' : 'Run Tests'}</span>
              </button>
              {adminTestResults.length > 0 && (
                <button
                  onClick={() => downloadReport('admin')}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Report</span>
                </button>
              )}
            </div>
          </div>

          {adminTestResults.length > 0 && (
            <div className="space-y-4">
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {adminStats.passedTests}/{adminStats.totalTests}
                    </div>
                    <div className="text-sm text-gray-600">Tests Passed</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {Math.round(
                        (adminStats.passedTests / adminStats.totalTests) * 100
                      )}
                      %
                    </div>
                    <div className="text-sm text-gray-600">Success Rate</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {adminStats.totalDuration}ms
                    </div>
                    <div className="text-sm text-gray-600">Total Duration</div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {adminTestResults.map((suite, suiteIndex) => (
                  <div key={suiteIndex} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center space-x-2">
                        {getStatusIcon(suite.passed)}
                        <h4 className="font-medium text-gray-900">
                          {suite.name}
                        </h4>
                      </div>
                      <div className="text-sm text-gray-600">
                        {suite.tests.filter(t => t.passed).length}/
                        {suite.tests.length} passed
                      </div>
                    </div>
                    <div className="space-y-2">
                      {suite.tests.map((test, testIndex) => (
                        <div
                          key={testIndex}
                          className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded"
                        >
                          <div className="flex items-center space-x-2">
                            {getStatusIcon(test.passed)}
                            <span className="text-sm text-gray-900">
                              {test.name}
                            </span>
                          </div>
                          <div className="flex items-center space-x-2 text-xs text-gray-600">
                            <span>{test.duration}ms</span>
                            {!test.passed && test.error && (
                              <span
                                className="text-red-600 max-w-xs truncate"
                                title={test.error}
                              >
                                {test.error}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!adminToken && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mt-4">
              <p className="text-sm text-yellow-800">
                <strong>Note:</strong> Some tests require admin authentication.
                Please ensure you're logged in as an admin to run the complete
                test suite.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'general' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-medium text-gray-900">
                General Integration Tests
              </h3>
              <p className="text-sm text-gray-600">
                Tests authentication, song management, user profile, and mobile
                features
              </p>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={runGeneralTests}
                disabled={isRunning}
                className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isRunning ? (
                  <Clock className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{isRunning ? 'Running...' : 'Run Tests'}</span>
              </button>
              {generalTestResults.length > 0 && (
                <button
                  onClick={() => downloadReport('general')}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Report</span>
                </button>
              )}
            </div>
          </div>

          {generalTestResults.length > 0 && (
            <div className="space-y-4">
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {generalStats.passedTests}/{generalStats.totalTests}
                    </div>
                    <div className="text-sm text-gray-600">Tests Passed</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {Math.round(
                        (generalStats.passedTests / generalStats.totalTests) *
                          100
                      )}
                      %
                    </div>
                    <div className="text-sm text-gray-600">Success Rate</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-gray-900">
                      {generalStats.totalDuration}ms
                    </div>
                    <div className="text-sm text-gray-600">Total Duration</div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {generalTestResults.map((suite, suiteIndex) => (
                  <div key={suiteIndex} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center space-x-2">
                        {getStatusIcon(suite.passed)}
                        <h4 className="font-medium text-gray-900">
                          {suite.name}
                        </h4>
                      </div>
                      <div className="text-sm text-gray-600">
                        {suite.tests.filter(t => t.passed).length}/
                        {suite.tests.length} passed
                      </div>
                    </div>
                    <div className="space-y-2">
                      {suite.tests.map((test, testIndex) => (
                        <div
                          key={testIndex}
                          className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded"
                        >
                          <div className="flex items-center space-x-2">
                            {getStatusIcon(test.passed)}
                            <span className="text-sm text-gray-900">
                              {test.name}
                            </span>
                          </div>
                          <div className="flex items-center space-x-2 text-xs text-gray-600">
                            <span>{test.duration}ms</span>
                            {!test.passed && test.error && (
                              <span
                                className="text-red-600 max-w-xs truncate"
                                title={test.error}
                              >
                                {test.error}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
