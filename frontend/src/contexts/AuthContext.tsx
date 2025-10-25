import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react'
import {
  User,
  LoginCredentials,
  RegisterData,
  AuthContextType,
  ApiError,
} from '../types'
import { authService } from '../services'

const AuthContext = createContext<AuthContextType | undefined>(undefined)

interface AuthProviderProps {
  children: ReactNode
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Check for existing authentication on app load
  useEffect(() => {
    const initializeAuth = () => {
      try {
        if (authService.isAuthenticated()) {
          const storedUser = authService.getStoredUser()
          if (storedUser) {
            setUser(storedUser)
          }
        }
      } catch (error) {
        console.error('Error initializing auth:', error)
        // Clear invalid data
        authService.clearStoredAuth()
      } finally {
        setLoading(false)
      }
    }

    initializeAuth()
  }, [])

  const login = async (credentials: LoginCredentials): Promise<void> => {
    setLoading(true)

    try {
      const { user, token } = await authService.login(credentials)

      // Store authentication data
      authService.storeAuthData(user, token)
      setUser(user)
    } catch (error: any) {
      console.error('Login error:', error)

      // Re-throw the error with improved context
      const apiError: ApiError = {
        message: error.message || 'Login failed. Please try again.',
        code: error.code || 'LOGIN_ERROR',
        status: error.status || 500,
        details: error.details,
      }
      throw apiError
    } finally {
      setLoading(false)
    }
  }

  const register = async (userData: RegisterData): Promise<void> => {
    setLoading(true)

    try {
      const { user, token } = await authService.register(userData)

      // Store authentication data
      authService.storeAuthData(user, token)
      setUser(user)
    } catch (error: any) {
      console.error('Registration error:', error)

      // Re-throw the error with improved context
      const apiError: ApiError = {
        message: error.message || 'Registration failed. Please try again.',
        code: error.code || 'REGISTRATION_ERROR',
        status: error.status || 500,
        details: error.details,
      }
      throw apiError
    } finally {
      setLoading(false)
    }
  }

  const logout = (): void => {
    try {
      // Call logout service (will handle server-side logout if needed)
      authService.logout()

      // Clear authentication data
      authService.clearStoredAuth()
      setUser(null)
    } catch (error) {
      console.error('Logout error:', error)
    }
  }

  const value: AuthContextType = {
    user,
    login,
    register,
    logout,
    loading,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export default AuthContext
