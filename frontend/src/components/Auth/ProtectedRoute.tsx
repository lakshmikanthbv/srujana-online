import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts'

interface ProtectedRouteProps {
  children: React.ReactNode
  requireAuth?: boolean
  requireAdmin?: boolean
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireAuth = true,
  requireAdmin = false,
}) => {
  const location = useLocation()
  const { user, loading } = useAuth()
  const isAdmin = user?.role === 'admin'

  // Show loading state while authentication is being checked
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary-600"></div>
      </div>
    )
  }

  // If authentication is required but user is not logged in
  if (requireAuth && !user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // If admin access is required but user is not admin
  if (requireAdmin && (!user || !isAdmin)) {
    return <Navigate to="/" replace />
  }

  // If user is logged in but trying to access login/register pages
  if (
    !requireAuth &&
    user &&
    (location.pathname === '/login' || location.pathname === '/register')
  ) {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}

export default ProtectedRoute
