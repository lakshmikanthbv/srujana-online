import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  toggleBodyScroll,
  GestureHandler,
  SwipeDirection,
} from '../../utils/gestureHandler'

interface BottomSheetProps {
  isOpen: boolean
  onClose: () => void
  title?: string
  children: React.ReactNode
  className?: string
  snapPoints?: number[] // Heights as percentages (e.g., [30, 60, 90])
  initialSnapPoint?: number
  showHandle?: boolean
}

const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  children,
  className = '',
  snapPoints = [90],
  initialSnapPoint = 0,
  showHandle = true,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null)
  const [currentSnapPoint, setCurrentSnapPoint] = useState(initialSnapPoint)
  const [isDragging] = useState(false)

  // Handle body scroll when sheet opens/closes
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

  // Handle swipe gestures
  useEffect(() => {
    if (!sheetRef.current) return

    const handleSwipe = (direction: SwipeDirection) => {
      if (direction.direction === 'down') {
        if (direction.distance > 100 && direction.velocity > 0.5) {
          // Fast swipe down - close or go to next snap point
          if (currentSnapPoint === 0) {
            onClose()
          } else {
            setCurrentSnapPoint(Math.max(0, currentSnapPoint - 1))
          }
        }
      } else if (direction.direction === 'up') {
        if (direction.distance > 100 && direction.velocity > 0.5) {
          // Fast swipe up - go to next snap point
          setCurrentSnapPoint(
            Math.min(snapPoints.length - 1, currentSnapPoint + 1)
          )
        }
      }
    }

    const cleanup = GestureHandler.addSwipeListeners(
      sheetRef.current,
      handleSwipe,
      { passive: false }
    )

    return cleanup
  }, [isOpen, currentSnapPoint, snapPoints.length, onClose])

  // Handle backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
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

  const currentHeight = snapPoints[currentSnapPoint]

  const sheetContent = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black bg-opacity-50 backdrop-blur-sm"
      onClick={handleBackdropClick}
    >
      <div
        ref={sheetRef}
        className={`
          w-full bg-white rounded-t-2xl shadow-xl
          transform transition-all duration-300 ease-out
          ${isOpen ? 'translate-y-0' : 'translate-y-full'}
          ${isDragging ? 'transition-none' : ''}
          ${className}
        `}
        style={{
          height: `${currentHeight}vh`,
          maxHeight: '90vh',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Handle */}
        {showHandle && (
          <div className="flex justify-center pt-3 pb-2">
            <div className="w-12 h-1 bg-gray-300 rounded-full cursor-grab active:cursor-grabbing"></div>
          </div>
        )}

        {/* Header */}
        {title && (
          <div className="px-4 pb-4">
            <h2 className="text-lg font-semibold text-gray-900 text-center">
              {title}
            </h2>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto mobile-scroll px-4 pb-safe-area-bottom">
          {children}
        </div>
      </div>
    </div>
  )

  return createPortal(sheetContent, document.body)
}

export default BottomSheet
