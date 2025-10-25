import axios, { AxiosInstance } from 'axios'
import config from '../config'

interface TestResult {
  endpoint: string
  method: string
  status: 'PASS' | 'FAIL' | 'SKIP'
  statusCode?: number
  message?: string
  error?: string
}

interface TestCredentials {
  adminToken?: string
  userToken?: string
  testSongId?: string
}

class APIValidator {
  private client: AxiosInstance
  private results: TestResult[] = []
  private credentials: TestCredentials = {}

  constructor(baseURL: string = `http://localhost:${config.PORT}`) {
    this.client = axios.create({
      baseURL,
      timeout: 10000,
      validateStatus: () => true, // Don't throw on any status code
    })
  }

  private addResult(result: TestResult): void {
    this.results.push(result)
    const status =
      result.status === 'PASS' ? '✅' : result.status === 'FAIL' ? '❌' : '⏭️'
    console.log(
      `${status} ${result.method} ${result.endpoint} - ${result.message || result.status}`
    )
    if (result.error) {
      console.log(`   Error: ${result.error}`)
    }
  }

  private async testEndpoint(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endpoint: string,
    expectedStatus: number | number[],
    data?: any,
    headers?: any,
    description?: string
  ): Promise<TestResult> {
    try {
      const response = await this.client.request({
        method,
        url: endpoint,
        data,
        headers,
      })

      const expectedCodes = Array.isArray(expectedStatus)
        ? expectedStatus
        : [expectedStatus]
      const isSuccess = expectedCodes.includes(response.status)

      const result: TestResult = {
        endpoint,
        method,
        status: isSuccess ? 'PASS' : 'FAIL',
        statusCode: response.status,
        message:
          description ||
          (isSuccess
            ? 'Success'
            : `Expected ${expectedCodes.join(' or ')}, got ${response.status}`),
      }

      if (!isSuccess) {
        result.error = response.data?.error?.message || response.statusText
      }

      return result
    } catch (error) {
      return {
        endpoint,
        method,
        status: 'FAIL',
        message: description || 'Request failed',
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  async validateHealthCheck(): Promise<void> {
    console.log('\n🏥 Testing Health Check...')
    const result = await this.testEndpoint(
      'GET',
      '/health',
      200,
      undefined,
      undefined,
      'Health check'
    )
    this.addResult(result)
  }

  async validateAuthEndpoints(): Promise<void> {
    console.log('\n🔐 Testing Authentication Endpoints...')

    // Test registration
    const registerData = {
      name: 'Test User',
      email: `test-${Date.now()}@example.com`,
      password: 'testpass123',
    }

    const registerResult = await this.testEndpoint(
      'POST',
      '/api/auth/register',
      201,
      registerData,
      undefined,
      'User registration'
    )
    this.addResult(registerResult)

    // Test login with the registered user
    if (registerResult.status === 'PASS') {
      const loginResult = await this.testEndpoint(
        'POST',
        '/api/auth/login',
        200,
        { email: registerData.email, password: registerData.password },
        undefined,
        'User login'
      )
      this.addResult(loginResult)

      // Store user token for later tests
      if (loginResult.status === 'PASS') {
        try {
          const response = await this.client.post('/api/auth/login', {
            email: registerData.email,
            password: registerData.password,
          })
          this.credentials.userToken = response.data.token
        } catch (error) {
          console.log('   Warning: Could not extract user token')
        }
      }
    }

    // Test invalid login
    const invalidLoginResult = await this.testEndpoint(
      'POST',
      '/api/auth/login',
      401,
      { email: 'invalid@example.com', password: 'wrongpass' },
      undefined,
      'Invalid login (should fail)'
    )
    this.addResult(invalidLoginResult)

    // Test registration with invalid data
    const invalidRegisterResult = await this.testEndpoint(
      'POST',
      '/api/auth/register',
      400,
      { name: '', email: 'invalid-email', password: '123' },
      undefined,
      'Invalid registration (should fail)'
    )
    this.addResult(invalidRegisterResult)
  }

  async validateSongEndpoints(): Promise<void> {
    console.log('\n🎵 Testing Song Endpoints...')

    // Test getting songs (public endpoint)
    const getSongsResult = await this.testEndpoint(
      'GET',
      '/api/songs',
      200,
      undefined,
      undefined,
      'Get all songs'
    )
    this.addResult(getSongsResult)

    // Test getting songs with category filter
    const getCategorySongsResult = await this.testEndpoint(
      'GET',
      '/api/songs?category=Classical',
      200,
      undefined,
      undefined,
      'Get songs by category'
    )
    this.addResult(getCategorySongsResult)

    // Test search functionality
    const searchSongsResult = await this.testEndpoint(
      'GET',
      '/api/songs?search=test',
      200,
      undefined,
      undefined,
      'Search songs'
    )
    this.addResult(searchSongsResult)

    // Test creating song without authentication (should fail)
    const unauthorizedCreateResult = await this.testEndpoint(
      'POST',
      '/api/songs',
      401,
      {
        title: 'Test Song',
        artist: 'Test Artist',
        category: 'Classical',
        lyrics: 'Test lyrics',
      },
      undefined,
      'Create song without auth (should fail)'
    )
    this.addResult(unauthorizedCreateResult)
  }

  async validateUserEndpoints(): Promise<void> {
    console.log('\n👤 Testing User Endpoints...')

    if (!this.credentials.userToken) {
      this.addResult({
        endpoint: '/api/users/*',
        method: 'GET',
        status: 'SKIP',
        message: 'No user token available',
      })
      return
    }

    const authHeaders = {
      Authorization: `Bearer ${this.credentials.userToken}`,
    }

    // Test getting user profile
    const getProfileResult = await this.testEndpoint(
      'GET',
      '/api/users/profile',
      200,
      undefined,
      authHeaders,
      'Get user profile'
    )
    this.addResult(getProfileResult)

    // Test updating user profile
    const updateProfileResult = await this.testEndpoint(
      'PUT',
      '/api/users/profile',
      200,
      { name: 'Updated Test User' },
      authHeaders,
      'Update user profile'
    )
    this.addResult(updateProfileResult)

    // Test getting favorites
    const getFavoritesResult = await this.testEndpoint(
      'GET',
      '/api/users/favorites',
      200,
      undefined,
      authHeaders,
      'Get user favorites'
    )
    this.addResult(getFavoritesResult)

    // Test accessing profile without auth (should fail)
    const unauthorizedProfileResult = await this.testEndpoint(
      'GET',
      '/api/users/profile',
      401,
      undefined,
      undefined,
      'Get profile without auth (should fail)'
    )
    this.addResult(unauthorizedProfileResult)
  }

  async validateLyricsEndpoints(): Promise<void> {
    console.log('\n📝 Testing Lyrics Endpoints...')

    if (!this.credentials.userToken) {
      this.addResult({
        endpoint: '/api/lyrics/*',
        method: 'POST',
        status: 'SKIP',
        message: 'No user token available',
      })
      return
    }

    const authHeaders = {
      Authorization: `Bearer ${this.credentials.userToken}`,
    }

    // Test lyrics upload without file (should fail)
    const noFileUploadResult = await this.testEndpoint(
      'POST',
      '/api/lyrics/upload',
      400,
      { songTitle: 'Test Song', language: 'english' },
      authHeaders,
      'Upload lyrics without file (should fail)'
    )
    this.addResult(noFileUploadResult)

    // Note: File upload testing would require multipart/form-data which is complex to test here
    // In a real scenario, you'd use a proper testing framework like Jest with supertest
  }

  async validateAdminEndpoints(): Promise<void> {
    console.log('\n👑 Testing Admin Endpoints...')

    if (!this.credentials.userToken) {
      this.addResult({
        endpoint: '/api/admin/*',
        method: 'GET',
        status: 'SKIP',
        message: 'No user token available',
      })
      return
    }

    const authHeaders = {
      Authorization: `Bearer ${this.credentials.userToken}`,
    }

    // Test admin endpoints with regular user (should fail)
    const unauthorizedAdminResult = await this.testEndpoint(
      'GET',
      '/api/admin/lyrics-uploads',
      403,
      undefined,
      authHeaders,
      'Access admin endpoint as user (should fail)'
    )
    this.addResult(unauthorizedAdminResult)
  }

  async validateErrorHandling(): Promise<void> {
    console.log('\n🚨 Testing Error Handling...')

    // Test 404 for non-existent endpoint
    const notFoundResult = await this.testEndpoint(
      'GET',
      '/api/nonexistent',
      404,
      undefined,
      undefined,
      '404 for non-existent endpoint'
    )
    this.addResult(notFoundResult)

    // Test invalid JSON
    const invalidJsonResult = await this.testEndpoint(
      'POST',
      '/api/auth/login',
      400,
      'invalid json',
      { 'Content-Type': 'application/json' },
      'Invalid JSON handling'
    )
    this.addResult(invalidJsonResult)
  }

  async runAllTests(): Promise<void> {
    console.log('🧪 Starting API Validation Tests...\n')
    console.log(`🔗 Testing against: ${this.client.defaults.baseURL}`)

    try {
      await this.validateHealthCheck()
      await this.validateAuthEndpoints()
      await this.validateSongEndpoints()
      await this.validateUserEndpoints()
      await this.validateLyricsEndpoints()
      await this.validateAdminEndpoints()
      await this.validateErrorHandling()

      this.printSummary()
    } catch (error) {
      console.error('❌ Test suite failed:', error)
    }
  }

  private printSummary(): void {
    const passed = this.results.filter(r => r.status === 'PASS').length
    const failed = this.results.filter(r => r.status === 'FAIL').length
    const skipped = this.results.filter(r => r.status === 'SKIP').length
    const total = this.results.length

    console.log('\n📊 Test Summary:')
    console.log(`✅ Passed: ${passed}`)
    console.log(`❌ Failed: ${failed}`)
    console.log(`⏭️  Skipped: ${skipped}`)
    console.log(`📈 Total: ${total}`)

    if (failed > 0) {
      console.log('\n❌ Failed Tests:')
      this.results
        .filter(r => r.status === 'FAIL')
        .forEach(r => {
          console.log(`   ${r.method} ${r.endpoint}: ${r.message}`)
          if (r.error) console.log(`      Error: ${r.error}`)
        })
    }

    const successRate =
      total > 0 ? Math.round((passed / (total - skipped)) * 100) : 0
    console.log(`\n🎯 Success Rate: ${successRate}%`)

    if (successRate >= 80) {
      console.log('🎉 API validation completed successfully!')
    } else {
      console.log(
        '⚠️  API validation completed with issues. Please review failed tests.'
      )
    }
  }
}

// Export for use in other files
export default APIValidator

// CLI execution
if (require.main === module) {
  const validator = new APIValidator()
  validator.runAllTests().catch(console.error)
}
