import React, { useState, useRef, useEffect } from 'react'

interface TouchFeedbackProps {
  children: React.ReactNode
  className?: string
  disabled?: boolean
  onPress?: () => void
  onLongPress?: () => void
  longPressDelay?: number
  feedbackType?: 'scale' | 'opacity' | 'highlight' | 'ripple'
  rippleColor?: string
}

interface RippleEffect {
  id: number
  x: number
  y: number
  size: number
}

const TouchFeedback: React.FC<TouchFeedbackProps> = ({
  children,
  className = '',
  disabled = false,
  onPress,
  onLongPress,
  longPressDelay = 500,
  feedbackType = 'scale',
  rippleColor = 'rgba(0, 0, 0, 0.1)',
}) => {
  const [isPressed, setIsPressed] = useState(false)
  const [ripples, setRipples] = useState<RippleEffect[]>([])
  const elementRef = useRef<HTMLDivElement>(null)
  const longPressTimerRef = useRef<NodeJS.Timeout>()
  const rippleIdRef = useRef(0)

  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled) return

    setIsPressed(true)

    // Handle ripple effect
    if (feedbackType === 'ripple' && elementRef.current) {
      const rect = elementRef.current.getBoundingClientRect()
      const touch = e.touches[0]
      const x = touch.clientX - rect.left
      const y = touch.clientY - rect.top
      const size = Math.max(rect.width, rect.height) * 2

      const newRipple: RippleEffect = {
        id: rippleIdRef.current++,
        x,
        y,
        size,
      }

      setRipples(prev => [...prev, newRipple])

      // Remove ripple after animation
      setTimeout(() => {
        setRipples(prev => prev.filter(ripple => ripple.id !== newRipple.id))
      }, 600)
    }

    // Handle long press
    if (onLongPress) {
      longPressTimerRef.current = setTimeout(() => {
        onLongPress()
        setIsPressed(false)
      }, longPressDelay)
    }
  }

  const handleTouchEnd = () => {
    if (disabled) return

    setIsPressed(false)

    // Clear long press timer
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = undefined
    }

    // Handle regular press
    if (onPress) {
      onPress()
    }
  }

  const handleTouchCancel = () => {
    setIsPressed(false)

    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = undefined
    }
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
      }
    }
  }, [])

  const getFeedbackStyles = () => {
    if (disabled || !isPressed) return {}

    switch (feedbackType) {
      case 'scale':
        return { transform: 'scale(0.98)' }
      case 'opacity':
        return { opacity: 0.7 }
      case 'highlight':
        return { backgroundColor: 'rgba(0, 0, 0, 0.05)' }
      default:
        return {}
    }
  }

  return (
    <div
      ref={elementRef}
      className={`relative overflow-hidden touch-manipulation ${className}`}
      style={{
        ...getFeedbackStyles(),
        transition: isPressed ? 'all 0.1s ease' : 'all 0.2s ease',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {children}

      {/* Ripple effects */}
      {feedbackType === 'ripple' &&
        ripples.map(ripple => (
          <div
            key={ripple.id}
            className="absolute pointer-events-none rounded-full animate-ping"
            style={{
              left: ripple.x - ripple.size / 2,
              top: ripple.y - ripple.size / 2,
              width: ripple.size,
              height: ripple.size,
              backgroundColor: rippleColor,
              animation: 'ripple 0.6s ease-out',
            }}
          />
        ))}
    </div>
  )
}

export default TouchFeedback
