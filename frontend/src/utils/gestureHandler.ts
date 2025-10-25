/**
 * Mobile gesture handling utilities for touch interactions
 */

export interface SwipeDirection {
  direction: 'left' | 'right' | 'up' | 'down'
  distance: number
  velocity: number
}

export interface TouchPosition {
  x: number
  y: number
  timestamp: number
}

export class GestureHandler {
  private startTouch: TouchPosition | null = null
  private threshold = 50 // Minimum distance for swipe
  private velocityThreshold = 0.3 // Minimum velocity for swipe

  /**
   * Handle touch start event
   */
  handleTouchStart = (event: TouchEvent): void => {
    const touch = event.touches[0]
    this.startTouch = {
      x: touch.clientX,
      y: touch.clientY,
      timestamp: Date.now(),
    }
  }

  /**
   * Handle touch end event and detect swipe
   */
  handleTouchEnd = (
    event: TouchEvent,
    onSwipe?: (direction: SwipeDirection) => void
  ): void => {
    if (!this.startTouch) return

    const touch = event.changedTouches[0]
    const endTouch: TouchPosition = {
      x: touch.clientX,
      y: touch.clientY,
      timestamp: Date.now(),
    }

    const swipe = this.detectSwipe(this.startTouch, endTouch)
    if (swipe && onSwipe) {
      onSwipe(swipe)
    }

    this.startTouch = null
  }

  /**
   * Detect swipe direction and properties
   */
  private detectSwipe(
    start: TouchPosition,
    end: TouchPosition
  ): SwipeDirection | null {
    const deltaX = end.x - start.x
    const deltaY = end.y - start.y
    const deltaTime = end.timestamp - start.timestamp

    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY)
    const velocity = distance / deltaTime

    // Check if swipe meets minimum requirements
    if (distance < this.threshold || velocity < this.velocityThreshold) {
      return null
    }

    // Determine primary direction
    const absDeltaX = Math.abs(deltaX)
    const absDeltaY = Math.abs(deltaY)

    let direction: 'left' | 'right' | 'up' | 'down'

    if (absDeltaX > absDeltaY) {
      // Horizontal swipe
      direction = deltaX > 0 ? 'right' : 'left'
    } else {
      // Vertical swipe
      direction = deltaY > 0 ? 'down' : 'up'
    }

    return {
      direction,
      distance,
      velocity,
    }
  }

  /**
   * Add swipe listeners to an element
   */
  static addSwipeListeners(
    element: HTMLElement,
    onSwipe: (direction: SwipeDirection) => void,
    options?: { passive?: boolean }
  ): () => void {
    const handler = new GestureHandler()

    const handleTouchStart = (e: TouchEvent) => handler.handleTouchStart(e)
    const handleTouchEnd = (e: TouchEvent) => handler.handleTouchEnd(e, onSwipe)

    const eventOptions = { passive: options?.passive ?? true }

    element.addEventListener('touchstart', handleTouchStart, eventOptions)
    element.addEventListener('touchend', handleTouchEnd, eventOptions)

    // Return cleanup function
    return () => {
      element.removeEventListener('touchstart', handleTouchStart)
      element.removeEventListener('touchend', handleTouchEnd)
    }
  }
}

/**
 * React hook for handling swipe gestures
 */
export const useSwipeGesture = (
  onSwipe: (direction: SwipeDirection) => void,
  options?: { threshold?: number; velocityThreshold?: number }
) => {
  const handler = new GestureHandler()

  if (options?.threshold) {
    handler['threshold'] = options.threshold
  }
  if (options?.velocityThreshold) {
    handler['velocityThreshold'] = options.velocityThreshold
  }

  return {
    onTouchStart: handler.handleTouchStart,
    onTouchEnd: (e: TouchEvent) => handler.handleTouchEnd(e, onSwipe),
  }
}

/**
 * Utility to check if device supports touch
 */
export const isTouchDevice = (): boolean => {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0
}

/**
 * Utility to get device type
 */
export const getDeviceType = (): 'mobile' | 'tablet' | 'desktop' => {
  const width = window.innerWidth

  if (width < 768) return 'mobile'
  if (width < 1024) return 'tablet'
  return 'desktop'
}

/**
 * Utility to check if device is in landscape mode
 */
export const isLandscape = (): boolean => {
  return window.innerWidth > window.innerHeight
}

/**
 * Utility to prevent default touch behaviors
 */
export const preventDefaultTouch = (event: TouchEvent): void => {
  event.preventDefault()
}

/**
 * Utility to enable/disable scroll on body (useful for modals)
 */
export const toggleBodyScroll = (enable: boolean): void => {
  if (enable) {
    document.body.style.overflow = ''
    document.body.style.position = ''
    document.body.style.width = ''
  } else {
    document.body.style.overflow = 'hidden'
    document.body.style.position = 'fixed'
    document.body.style.width = '100%'
  }
}
