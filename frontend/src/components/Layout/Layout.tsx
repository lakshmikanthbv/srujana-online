import React from 'react'
import { Outlet } from 'react-router-dom'
import Navigation from './Navigation'
import Container from '../UI/Container'
import { MiniPlayer } from '../Music/MiniPlayer'

interface LayoutProps {
  children?: React.ReactNode
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Navigation />
      <main className="flex-1 py-6 pb-20 sm:pb-6">
        <Container>{children || <Outlet />}</Container>
      </main>

      {/* Mini Player - Fixed at bottom on mobile */}
      <MiniPlayer className="fixed bottom-0 left-0 right-0 z-40 sm:hidden" />

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 py-8 mt-12">
        <Container>
          <div className="text-center text-gray-600">
            <p>&copy; 2024 Srujana Online. All rights reserved.</p>
            <p className="mt-2 text-sm">
              Simplified music learning platform for Srujana Sangeetha Samuha
            </p>
          </div>
        </Container>
      </footer>
    </div>
  )
}

export default Layout
