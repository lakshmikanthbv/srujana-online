/**
 * Integration testing utilities for validating frontend-backend connectivity
 */

import { config } from '../config/environment'

interface TestResult {
  name: string
  passed: boolean
  error?: string
  duration: number
  details?: any
}

interface IntegrationTestSuite {
  name: string
  tests: TestResult[]
  passed: boolean
  duration: number
}

/**
 * Test authentication endpoints
 */
export const testAuthenticationFlow = async (): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Register endpoint
  const registerTest = await runTest('User Registration', async () => {
    const response = await fetch(`${config.apiBaseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test User',
        email: `test-${Date.now()}@example.com`,
        password: 'testpassword123',
      }),
    })

    if (!response.ok) {
      throw new Error(`Registration failed: ${response.status}`)
    }

    const data = await response.json()
    if (!data.success || !data.token) {
      throw new Error('Registration response missing required fields')
    }

    return { token: data.token, user: data.user }
  })
  tests.push(registerTest)

  // Test 2: Login endpoint (only if registration succeeded)
  if (registerTest.passed) {
    const loginTest = await runTest('User Login', async () => {
      const response = await fetch(`${config.apiBaseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: registerTest.details.user.email,
          password: 'testpassword123',
        }),
      })

      if (!response.ok) {
        throw new Error(`Login failed: ${response.status}`)
      }

      const data = await response.json()
      if (!data.success || !data.token) {
        throw new Error('Login response missing required fields')
      }

      return { token: data.token }
    })
    tests.push(loginTest)
  }

  return tests
}

/**
 * Test song management endpoints
 */
export const testSongManagement = async (): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Get songs (public endpoint)
  const getSongsTest = await runTest('Get Songs', async () => {
    const response = await fetch(`${config.apiBaseUrl}/songs`)

    if (!response.ok) {
      throw new Error(`Get songs failed: ${response.status}`)
    }

    const data = await response.json()
    if (!data.success || !Array.isArray(data.songs)) {
      throw new Error('Songs response missing required fields')
    }

    return { count: data.songs.length }
  })
  tests.push(getSongsTest)

  // Test 2: Search songs
  const searchTest = await runTest('Search Songs', async () => {
    const response = await fetch(`${config.apiBaseUrl}/songs/search?query=test`)

    if (!response.ok) {
      throw new Error(`Search failed: ${response.status}`)
    }

    const data = await response.json()
    if (!data.success || !Array.isArray(data.results)) {
      throw new Error('Search response missing required fields')
    }

    return { resultCount: data.results.length }
  })
  tests.push(searchTest)

  return tests
}

/**
 * Test user profile endpoints
 */
export const testUserProfile = async (token: string): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Get profile
  const getProfileTest = await runTest('Get User Profile', async () => {
    const response = await fetch(`${config.apiBaseUrl}/users/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    if (!response.ok) {
      throw new Error(`Get profile failed: ${response.status}`)
    }

    const data = await response.json()
    if (!data.success || !data.user) {
      throw new Error('Profile response missing required fields')
    }

    return { user: data.user }
  })
  tests.push(getProfileTest)

  // Test 2: Get favorites
  const getFavoritesTest = await runTest('Get User Favorites', async () => {
    const response = await fetch(`${config.apiBaseUrl}/users/favorites`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    if (!response.ok) {
      throw new Error(`Get favorites failed: ${response.status}`)
    }

    const data = await response.json()
    if (!data.success || !Array.isArray(data.favorites)) {
      throw new Error('Favorites response missing required fields')
    }

    return { count: data.favorites.length }
  })
  tests.push(getFavoritesTest)

  return tests
}

/**
 * Test lyrics upload functionality
 */
export const testLyricsUpload = async (
  token: string
): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Get pending uploads (admin only)
  const getPendingTest = await runTest('Get Pending Lyrics', async () => {
    const response = await fetch(`${config.apiBaseUrl}/admin/lyrics-uploads`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    // This might fail if user is not admin, which is OK
    if (response.status === 403) {
      return { message: 'User not admin (expected)' }
    }

    if (!response.ok) {
      throw new Error(`Get pending uploads failed: ${response.status}`)
    }

    const data = await response.json()
    if (!data.success || !Array.isArray(data.uploads)) {
      throw new Error('Pending uploads response missing required fields')
    }

    return { count: data.uploads.length }
  })
  tests.push(getPendingTest)

  return tests
}

/**
 * Test mobile-specific features
 */
export const testMobileFeatures = async (): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Touch support
  const touchTest = await runTest('Touch Support', async () => {
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0
    if (!hasTouch) {
      throw new Error('Touch events not supported')
    }
    return { touchPoints: navigator.maxTouchPoints }
  })
  tests.push(touchTest)

  // Test 2: Audio support
  const audioTest = await runTest('Audio Support', async () => {
    const audio = document.createElement('audio')
    const canPlayMP3 = audio.canPlayType('audio/mpeg') !== ''
    const canPlayOGG = audio.canPlayType('audio/ogg') !== ''

    if (!canPlayMP3 && !canPlayOGG) {
      throw new Error('No supported audio formats')
    }

    return { mp3: canPlayMP3, ogg: canPlayOGG }
  })
  tests.push(audioTest)

  // Test 3: Service Worker support
  const swTest = await runTest('Service Worker Support', async () => {
    if (!('serviceWorker' in navigator)) {
      throw new Error('Service Worker not supported')
    }

    const registration = await navigator.serviceWorker.getRegistration()
    return { registered: !!registration }
  })
  tests.push(swTest)

  return tests
}

/**
 * Run comprehensive integration tests
 */
export const runIntegrationTests = async (): Promise<
  IntegrationTestSuite[]
> => {
  console.log('🧪 Starting integration tests...')
  const startTime = Date.now()

  const suites: IntegrationTestSuite[] = []

  try {
    // Test 1: Authentication Flow
    const authTests = await testAuthenticationFlow()
    suites.push({
      name: 'Authentication',
      tests: authTests,
      passed: authTests.every(t => t.passed),
      duration: authTests.reduce((sum, t) => sum + t.duration, 0),
    })

    // Test 2: Song Management
    const songTests = await testSongManagement()
    suites.push({
      name: 'Song Management',
      tests: songTests,
      passed: songTests.every(t => t.passed),
      duration: songTests.reduce((sum, t) => sum + t.duration, 0),
    })

    // Test 3: User Profile (if we have a token from auth tests)
    const authToken = authTests.find(
      t => t.name === 'User Registration' && t.passed
    )?.details?.token
    if (authToken) {
      const profileTests = await testUserProfile(authToken)
      suites.push({
        name: 'User Profile',
        tests: profileTests,
        passed: profileTests.every(t => t.passed),
        duration: profileTests.reduce((sum, t) => sum + t.duration, 0),
      })

      // Test 4: Lyrics Upload
      const lyricsTests = await testLyricsUpload(authToken)
      suites.push({
        name: 'Lyrics Upload',
        tests: lyricsTests,
        passed: lyricsTests.every(t => t.passed),
        duration: lyricsTests.reduce((sum, t) => sum + t.duration, 0),
      })
    }

    // Test 5: Mobile Features
    const mobileTests = await testMobileFeatures()
    suites.push({
      name: 'Mobile Features',
      tests: mobileTests,
      passed: mobileTests.every(t => t.passed),
      duration: mobileTests.reduce((sum, t) => sum + t.duration, 0),
    })
  } catch (error) {
    console.error('Integration tests failed:', error)
  }

  const totalDuration = Date.now() - startTime
  const totalTests = suites.reduce((sum, suite) => sum + suite.tests.length, 0)
  const passedTests = suites.reduce(
    (sum, suite) => sum + suite.tests.filter(t => t.passed).length,
    0
  )

  console.log(`🧪 Integration tests completed in ${totalDuration}ms`)
  console.log(`✅ ${passedTests}/${totalTests} tests passed`)

  return suites
}

/**
 * Helper function to run individual tests
 */
const runTest = async (
  name: string,
  testFn: () => Promise<any>
): Promise<TestResult> => {
  const startTime = Date.now()

  try {
    const details = await testFn()
    const duration = Date.now() - startTime

    console.log(`✅ ${name} (${duration}ms)`)
    return {
      name,
      passed: true,
      duration,
      details,
    }
  } catch (error) {
    const duration = Date.now() - startTime
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error'

    console.error(`❌ ${name} (${duration}ms): ${errorMessage}`)
    return {
      name,
      passed: false,
      duration,
      error: errorMessage,
    }
  }
}

/**
 * Generate test report
 */
export const generateTestReport = (suites: IntegrationTestSuite[]): string => {
  const totalTests = suites.reduce((sum, suite) => sum + suite.tests.length, 0)
  const passedTests = suites.reduce(
    (sum, suite) => sum + suite.tests.filter(t => t.passed).length,
    0
  )
  const totalDuration = suites.reduce((sum, suite) => sum + suite.duration, 0)

  let report = `# Integration Test Report\n\n`
  report += `**Summary:** ${passedTests}/${totalTests} tests passed (${Math.round((passedTests / totalTests) * 100)}%)\n`
  report += `**Duration:** ${totalDuration}ms\n`
  report += `**Timestamp:** ${new Date().toISOString()}\n\n`

  suites.forEach(suite => {
    const suitePassed = suite.tests.filter(t => t.passed).length
    const suiteTotal = suite.tests.length

    report += `## ${suite.name} (${suitePassed}/${suiteTotal})\n\n`

    suite.tests.forEach(test => {
      const status = test.passed ? '✅' : '❌'
      report += `- ${status} **${test.name}** (${test.duration}ms)\n`

      if (!test.passed && test.error) {
        report += `  - Error: ${test.error}\n`
      }

      if (test.details) {
        report += `  - Details: ${JSON.stringify(test.details)}\n`
      }
    })

    report += '\n'
  })

  return report
}
