import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  toggleBodyScroll,
  GestureHandler,
  SwipeDirection,
} from '../../utils/gestureHandler'

interface MobileModalProps {
  isOpen: boolean
  onClose: () => void
  title?: string
  children: React.ReactNode
  className?: string
  showCloseButton?: boolean
  swipeToClose?: boolean
}

const MobileModal: React.FC<MobileModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  className = '',
  showCloseButton = true,
  swipeToClose = true,
}) => {
  const modalRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  // Handle body scroll when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      toggleBodyScroll(false)
    } else {
      toggleBodyScroll(true)
    }

    return () => {
      toggleBodyScroll(true)
    }
  }, [isOpen])

  // Handle swipe to close
  useEffect(() => {
    if (!swipeToClose || !contentRef.current) return

    const handleSwipe = (direction: SwipeDirection) => {
      if (direction.direction === 'down' && direction.distance > 100) {
        onClose()
      }
    }

    const cleanup = GestureHandler.addSwipeListeners(
      contentRef.current,
      handleSwipe,
      { passive: false }
    )

    return cleanup
  }, [isOpen, swipeToClose, onClose])

  // Handle backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === modalRef.current) {
      onClose()
    }
  }

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const modalContent = (
    <div
      ref={modalRef}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm"
      onClick={handleBackdropClick}
    >
      <div
        ref={contentRef}
        className={`
          w-full max-w-md mx-auto bg-white 
          sm:rounded-lg rounded-t-2xl 
          max-h-[90vh] sm:max-h-[80vh] 
          overflow-hidden shadow-xl
          transform transition-all duration-300 ease-out
          ${isOpen ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'}
          ${className}
        `}
        onClick={e => e.stopPropagation()}
      >
        {/* Swipe indicator (mobile only) */}
        {swipeToClose && (
          <div className="sm:hidden flex justify-center pt-2 pb-1">
            <div className="w-12 h-1 bg-gray-300 rounded-full"></div>
          </div>
        )}

        {/* Header */}
        {(title || showCloseButton) && (
          <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200">
            {title && (
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900">
                {title}
              </h2>
            )}
            {showCloseButton && (
              <button
                onClick={onClose}
                className="p-2 text-gray-400 hover:text-gray-600 transition-colors touch-manipulation"
                style={{ minHeight: '44px', minWidth: '44px' }}
                aria-label="Close modal"
              >
                <svg
                  className="w-6 h-6"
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
              </button>
            )}
          </div>
        )}

        {/* Content */}
        <div className="overflow-y-auto mobile-scroll flex-1">{children}</div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}

export default MobileModal
