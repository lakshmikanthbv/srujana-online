import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { RegisterForm } from '../components'
import { useAuth } from '../contexts'

const RegisterPage: React.FC = () => {
  const { register, loading } = useAuth()
  const navigate = useNavigate()

  const handleRegister = async (userData: {
    name: string
    email: string
    password: string
  }) => {
    try {
      await register(userData)
      navigate('/')
    } catch (error) {
      // Error is already handled by RegisterForm component
      // The AuthContext will throw the error, and RegisterForm will catch and display it
      throw error
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-white rounded-lg shadow-sm p-8">
        <h1 className="text-2xl font-bold text-center text-gray-900 mb-8">
          Join Srujana Online
        </h1>

        <RegisterForm onRegister={handleRegister} loading={loading} />

        <div className="mt-6 text-center">
          <Link
            to="/login"
            className="text-primary-600 hover:text-primary-700 font-medium"
          >
            Already have an account? Login here
          </Link>
        </div>
      </div>
    </div>
  )
}

export default RegisterPage
