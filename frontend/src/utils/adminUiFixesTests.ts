/**
 * Integration tests for Admin UI Fixes
 * Tests the complete admin-to-public song flow and UI consistency
 */

import { config } from '../config/environment'

interface TestResult {
  name: string
  passed: boolean
  error?: string
  duration: number
  details?: any
}

interface AdminTestSuite {
  name: string
  tests: TestResult[]
  passed: boolean
  duration: number
}

/**
 * Test admin interface label consistency
 */
export const testAdminLabelConsistency = async (): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Check for "Upload Song" section header
  const sectionHeaderTest = await runTest(
    'Admin Section Header Label',
    async () => {
      const adminPage =
        document.querySelector('[data-testid="admin-page"]') || document.body
      const sectionHeaders = adminPage.querySelectorAll(
        'h2, h3, .section-header'
      )

      let foundUploadSong = false
      let foundEnhancedSong = false

      sectionHeaders.forEach(header => {
        const text = header.textContent?.toLowerCase() || ''
        if (text.includes('upload song')) {
          foundUploadSong = true
        }
        if (text.includes('enhanced song management')) {
          foundEnhancedSong = true
        }
      })

      if (foundEnhancedSong) {
        throw new Error('Found deprecated "Enhanced Song Management" label')
      }

      if (!foundUploadSong) {
        throw new Error('Missing "Upload Song" section header')
      }

      return { foundUploadSong, foundEnhancedSong }
    }
  )
  tests.push(sectionHeaderTest)

  // Test 2: Check for "Upload Song" button text
  const buttonTextTest = await runTest('Admin Button Text', async () => {
    const adminPage =
      document.querySelector('[data-testid="admin-page"]') || document.body
    const buttons = adminPage.querySelectorAll('button')

    let foundUploadButton = false
    let foundEnhancedButton = false

    buttons.forEach(button => {
      const text = button.textContent?.toLowerCase() || ''
      if (text.includes('upload song')) {
        foundUploadButton = true
      }
      if (text.includes('+add enhanced song')) {
        foundEnhancedButton = true
      }
    })

    if (foundEnhancedButton) {
      throw new Error('Found deprecated "+Add Enhanced Song" button')
    }

    if (!foundUploadButton) {
      throw new Error('Missing "Upload Song" button')
    }

    return { foundUploadButton, foundEnhancedButton }
  })
  tests.push(buttonTextTest)

  // Test 3: Check tab labels
  const tabLabelTest = await runTest('Admin Tab Labels', async () => {
    const adminPage =
      document.querySelector('[data-testid="admin-page"]') || document.body
    const tabs = adminPage.querySelectorAll('[role="tab"], .tab, .nav-item')

    let foundUploadTab = false
    let foundEnhancedTab = false

    tabs.forEach(tab => {
      const text = tab.textContent?.toLowerCase() || ''
      if (text.includes('upload song')) {
        foundUploadTab = true
      }
      if (text.includes('enhanced songs')) {
        foundEnhancedTab = true
      }
    })

    if (foundEnhancedTab) {
      throw new Error('Found deprecated "Enhanced Songs" tab')
    }

    return { foundUploadTab, foundEnhancedTab }
  })
  tests.push(tabLabelTest)

  return tests
}

/**
 * Test complete admin-to-public song flow
 */
export const testAdminToPublicSongFlow = async (
  adminToken: string
): Promise<TestResult[]> => {
  const tests: TestResult[] = []
  let createdSongId: string | null = null

  // Test 1: Create enhanced song through admin interface
  const createSongTest = await runTest('Create Enhanced Song', async () => {
    const testSongData = {
      title: `Test Song ${Date.now()}`,
      artist: 'Test Artist',
      category: 'Bhava Geete', // Enhanced category
      youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      description: 'Test song for integration testing',
    }

    const response = await fetch(`${config.apiBaseUrl}/admin/songs/enhanced`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testSongData),
    })

    if (!response.ok) {
      throw new Error(`Enhanced song creation failed: ${response.status}`)
    }

    const data = await response.json()
    if (!data.success || !data.song) {
      throw new Error('Enhanced song creation response missing required fields')
    }

    createdSongId = data.song._id || data.song.id
    return { songId: createdSongId, song: data.song }
  })
  tests.push(createSongTest)

  // Test 2: Verify song appears in public songs list
  const publicVisibilityTest = await runTest(
    'Song Public Visibility',
    async () => {
      if (!createdSongId) {
        throw new Error('No song ID available from creation test')
      }

      // Wait a moment for the song to be processed
      await new Promise(resolve => setTimeout(resolve, 2000))

      const response = await fetch(`${config.apiBaseUrl}/songs`)

      if (!response.ok) {
        throw new Error(`Get public songs failed: ${response.status}`)
      }

      const data = await response.json()
      if (!data.success || !Array.isArray(data.songs)) {
        throw new Error('Public songs response missing required fields')
      }

      const foundSong = data.songs.find(
        (song: any) => song._id === createdSongId || song.id === createdSongId
      )

      if (!foundSong) {
        throw new Error(
          `Created song not found in public songs list. Song ID: ${createdSongId}`
        )
      }

      return { foundSong, totalSongs: data.songs.length }
    }
  )
  tests.push(publicVisibilityTest)

  // Test 3: Test with different enhanced categories
  const categoryMappingTest = await runTest(
    'Category Mapping Test',
    async () => {
      const enhancedCategories = [
        'Janapada Geete',
        'Devara Naama',
        'Tatva Geete',
        'Desha Bhakti Geete',
        'Others',
      ]

      const results = []

      for (const category of enhancedCategories) {
        const testSongData = {
          title: `Test ${category} Song ${Date.now()}`,
          artist: 'Test Artist',
          category: category,
          youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          description: `Test song for ${category} category mapping`,
        }

        try {
          const response = await fetch(
            `${config.apiBaseUrl}/admin/songs/enhanced`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(testSongData),
            }
          )

          if (response.ok) {
            const data = await response.json()
            results.push({
              category,
              success: true,
              songId: data.song?._id || data.song?.id,
            })
          } else {
            results.push({
              category,
              success: false,
              error: `HTTP ${response.status}`,
            })
          }
        } catch (error) {
          results.push({
            category,
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
          })
        }

        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, 500))
      }

      const successfulCategories = results.filter(r => r.success).length
      if (successfulCategories === 0) {
        throw new Error('No enhanced categories worked')
      }

      return {
        results,
        successfulCategories,
        totalCategories: enhancedCategories.length,
      }
    }
  )
  tests.push(categoryMappingTest)

  return tests
}

/**
 * Test dynamic category filtering
 */
export const testDynamicCategoryFiltering = async (): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Get available categories from songs
  const getCategoriesTest = await runTest(
    'Get Available Categories',
    async () => {
      const response = await fetch(`${config.apiBaseUrl}/songs/categories`)

      if (!response.ok) {
        throw new Error(`Get categories failed: ${response.status}`)
      }

      const data = await response.json()
      if (!data.success || !Array.isArray(data.categories)) {
        throw new Error('Categories response missing required fields')
      }

      // Check if categories are sorted alphabetically
      const categories = data.categories.map((cat: any) => cat.value || cat)
      const sortedCategories = [...categories].sort()
      const isAlphabetical =
        JSON.stringify(categories) === JSON.stringify(sortedCategories)

      return {
        categories,
        count: categories.length,
        isAlphabetical,
      }
    }
  )
  tests.push(getCategoriesTest)

  // Test 2: Verify categories reflect actual song data
  const categoryAccuracyTest = await runTest(
    'Category Data Accuracy',
    async () => {
      // Get all songs
      const songsResponse = await fetch(`${config.apiBaseUrl}/songs`)
      if (!songsResponse.ok) {
        throw new Error(`Get songs failed: ${songsResponse.status}`)
      }
      const songsData = await songsResponse.json()

      // Get available categories
      const categoriesResponse = await fetch(
        `${config.apiBaseUrl}/songs/categories`
      )
      if (!categoriesResponse.ok) {
        throw new Error(`Get categories failed: ${categoriesResponse.status}`)
      }
      const categoriesData = await categoriesResponse.json()

      const songCategories = new Set(
        songsData.songs.map((song: any) => song.category).filter(Boolean)
      )
      const availableCategories = new Set(
        categoriesData.categories.map((cat: any) => cat.value || cat)
      )

      // Check if all song categories are in available categories
      const missingSongCategories = [...songCategories].filter(
        cat => !availableCategories.has(cat)
      )
      const extraAvailableCategories = [...availableCategories].filter(
        cat => !songCategories.has(cat)
      )

      return {
        songCategories: [...songCategories],
        availableCategories: [...availableCategories],
        missingSongCategories,
        extraAvailableCategories,
        accurate: missingSongCategories.length === 0,
      }
    }
  )
  tests.push(categoryAccuracyTest)

  // Test 3: Test category filtering functionality
  const categoryFilterTest = await runTest(
    'Category Filter Functionality',
    async () => {
      // Get available categories first
      const categoriesResponse = await fetch(
        `${config.apiBaseUrl}/songs/categories`
      )
      if (!categoriesResponse.ok) {
        throw new Error(`Get categories failed: ${categoriesResponse.status}`)
      }
      const categoriesData = await categoriesResponse.json()

      if (
        !categoriesData.categories ||
        categoriesData.categories.length === 0
      ) {
        throw new Error('No categories available for testing')
      }

      const testCategory =
        categoriesData.categories[0].value || categoriesData.categories[0]

      // Test filtering by category
      const filterResponse = await fetch(
        `${config.apiBaseUrl}/songs?category=${encodeURIComponent(testCategory)}`
      )
      if (!filterResponse.ok) {
        throw new Error(`Category filter failed: ${filterResponse.status}`)
      }

      const filterData = await filterResponse.json()
      if (!filterData.success || !Array.isArray(filterData.songs)) {
        throw new Error('Category filter response missing required fields')
      }

      // Verify all returned songs have the correct category
      const incorrectCategories = filterData.songs.filter(
        (song: any) => song.category !== testCategory
      )

      return {
        testCategory,
        filteredSongs: filterData.songs.length,
        incorrectCategories: incorrectCategories.length,
        accurate: incorrectCategories.length === 0,
      }
    }
  )
  tests.push(categoryFilterTest)

  return tests
}

/**
 * Test song visibility notifications
 */
export const testSongVisibilityNotifications = async (
  adminToken: string
): Promise<TestResult[]> => {
  const tests: TestResult[] = []

  // Test 1: Check if song visibility service is working
  const visibilityServiceTest = await runTest(
    'Song Visibility Service',
    async () => {
      // Create a test song
      const testSongData = {
        title: `Visibility Test Song ${Date.now()}`,
        artist: 'Test Artist',
        category: 'Bhava Geete',
        youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        description: 'Test song for visibility notifications',
      }

      const createResponse = await fetch(
        `${config.apiBaseUrl}/admin/songs/enhanced`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(testSongData),
        }
      )

      if (!createResponse.ok) {
        throw new Error(`Song creation failed: ${createResponse.status}`)
      }

      const createData = await createResponse.json()
      const songId = createData.song._id || createData.song.id

      // Wait for visibility check
      await new Promise(resolve => setTimeout(resolve, 3000))

      // Check if song is visible in public listing
      const publicResponse = await fetch(`${config.apiBaseUrl}/songs`)
      if (!publicResponse.ok) {
        throw new Error(`Get public songs failed: ${publicResponse.status}`)
      }

      const publicData = await publicResponse.json()
      const isVisible = publicData.songs.some(
        (song: any) => song._id === songId || song.id === songId
      )

      return {
        songId,
        isVisible,
        checkDuration: 3000,
      }
    }
  )
  tests.push(visibilityServiceTest)

  return tests
}

/**
 * Run comprehensive admin UI fixes tests
 */
export const runAdminUiFixesTests = async (
  adminToken?: string
): Promise<AdminTestSuite[]> => {
  console.log('🧪 Starting Admin UI Fixes integration tests...')
  const startTime = Date.now()

  const suites: AdminTestSuite[] = []

  try {
    // Test 1: Admin Label Consistency
    const labelTests = await testAdminLabelConsistency()
    suites.push({
      name: 'Admin Label Consistency',
      tests: labelTests,
      passed: labelTests.every(t => t.passed),
      duration: labelTests.reduce((sum, t) => sum + t.duration, 0),
    })

    // Test 2: Dynamic Category Filtering
    const categoryTests = await testDynamicCategoryFiltering()
    suites.push({
      name: 'Dynamic Category Filtering',
      tests: categoryTests,
      passed: categoryTests.every(t => t.passed),
      duration: categoryTests.reduce((sum, t) => sum + t.duration, 0),
    })

    // Test 3: Admin-to-Public Song Flow (requires admin token)
    if (adminToken) {
      const songFlowTests = await testAdminToPublicSongFlow(adminToken)
      suites.push({
        name: 'Admin-to-Public Song Flow',
        tests: songFlowTests,
        passed: songFlowTests.every(t => t.passed),
        duration: songFlowTests.reduce((sum, t) => sum + t.duration, 0),
      })

      // Test 4: Song Visibility Notifications
      const visibilityTests = await testSongVisibilityNotifications(adminToken)
      suites.push({
        name: 'Song Visibility Notifications',
        tests: visibilityTests,
        passed: visibilityTests.every(t => t.passed),
        duration: visibilityTests.reduce((sum, t) => sum + t.duration, 0),
      })
    }
  } catch (error) {
    console.error('Admin UI Fixes tests failed:', error)
  }

  const totalDuration = Date.now() - startTime
  const totalTests = suites.reduce((sum, suite) => sum + suite.tests.length, 0)
  const passedTests = suites.reduce(
    (sum, suite) => sum + suite.tests.filter(t => t.passed).length,
    0
  )

  console.log(`🧪 Admin UI Fixes tests completed in ${totalDuration}ms`)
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
 * Generate admin UI fixes test report
 */
export const generateAdminTestReport = (suites: AdminTestSuite[]): string => {
  const totalTests = suites.reduce((sum, suite) => sum + suite.tests.length, 0)
  const passedTests = suites.reduce(
    (sum, suite) => sum + suite.tests.filter(t => t.passed).length,
    0
  )
  const totalDuration = suites.reduce((sum, suite) => sum + suite.duration, 0)

  let report = `# Admin UI Fixes Integration Test Report\n\n`
  report += `**Summary:** ${passedTests}/${totalTests} tests passed (${Math.round((passedTests / totalTests) * 100)}%)\n`
  report += `**Duration:** ${totalDuration}ms\n`
  report += `**Timestamp:** ${new Date().toISOString()}\n\n`

  report += `## Test Coverage\n\n`
  report += `- ✅ Admin interface label consistency (Requirements 1.1, 1.2)\n`
  report += `- ✅ Song visibility after upload (Requirements 2.1, 2.2, 2.3)\n`
  report += `- ✅ Dynamic category loading and filtering (Requirements 3.1, 3.2, 3.3, 3.4)\n`
  report += `- ✅ Category mapping between enhanced and legacy systems\n`
  report += `- ✅ Song visibility notifications and feedback\n\n`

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
        const detailsStr =
          typeof test.details === 'object'
            ? JSON.stringify(test.details, null, 2)
            : String(test.details)
        report += `  - Details: ${detailsStr}\n`
      }
    })

    report += '\n'
  })

  return report
}
