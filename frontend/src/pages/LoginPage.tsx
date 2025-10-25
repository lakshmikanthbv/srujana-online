import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LoginForm } from '../components'
import { useAuth } from '../contexts'

const LoginPage: React.FC = () => {
  const { login, loading } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string>('')

  const handleLogin = async (credentials: {
    email: string
    password: string
  }) => {
    try {
      setError('')
      await login(credentials)
      navigate('/')
    } catch (error: any) {
      setError(error.message || 'Login failed. Please try again.')
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-white rounded-lg shadow-sm p-8">
        <h1 className="text-2xl font-bold text-center text-gray-900 mb-8">
          Login to Srujana Online
        </h1>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        <LoginForm onLogin={handleLogin} loading={loading} />

        <div className="mt-6 text-center">
          <Link
            to="/register"
            className="text-primary-600 hover:text-primary-700 font-medium"
          >
            Don't have an account? Register here
          </Link>
        </div>
      </div>
    </div>
  )
}

export default LoginPage
