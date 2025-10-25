import { Song } from '../types'
import musicService from './musicService'

export interface VisibilityCheckResult {
  isVisible: boolean
  song?: Song
  error?: string
  checkTime: number
}

export interface VisibilityNotification {
  id: string
  songTitle: string
  uploadTime: number
  checkTime: number
  isVisible: boolean
  message: string
  type: 'success' | 'warning' | 'error'
}

class SongVisibilityService {
  private notifications: VisibilityNotification[] = []
  private checkTimeouts: Map<string, NodeJS.Timeout> = new Map()
  private readonly VISIBILITY_TIMEOUT = 30000 // 30 seconds as per requirements
  private readonly CHECK_INTERVAL = 5000 // Check every 5 seconds

  // Check if a song is visible in the public listing
  async checkSongVisibility(
    songTitle: string,
    expectedCategory?: string
  ): Promise<VisibilityCheckResult> {
    try {
      const checkTime = Date.now()

      // Search for the song in the public listing
      const searchResults = await musicService.searchSongs({
        query: songTitle,
        category: expectedCategory,
      })

      // Check if the song appears in search results
      const foundSong = searchResults.results.find(
        result =>
          result.song.title.toLowerCase().trim() ===
          songTitle.toLowerCase().trim()
      )

      if (foundSong) {
        return {
          isVisible: true,
          song: foundSong.song,
          checkTime,
        }
      }

      // Also check by category if provided
      if (expectedCategory) {
        const categoryResults =
          await musicService.getSongsByCategory(expectedCategory)
        const foundInCategory = categoryResults.find(
          song =>
            song.title.toLowerCase().trim() === songTitle.toLowerCase().trim()
        )

        if (foundInCategory) {
          return {
            isVisible: true,
            song: foundInCategory,
            checkTime,
          }
        }
      }

      return {
        isVisible: false,
        checkTime,
      }
    } catch (error) {
      console.error('Error checking song visibility:', error)
      return {
        isVisible: false,
        error:
          error instanceof Error
            ? error.message
            : 'Failed to check song visibility',
        checkTime: Date.now(),
      }
    }
  }

  // Start monitoring a song's visibility after upload
  startVisibilityMonitoring(
    songTitle: string,
    expectedCategory?: string,
    onUpdate?: (notification: VisibilityNotification) => void
  ): string {
    const notificationId = `${songTitle}-${Date.now()}`
    const uploadTime = Date.now()

    // Clear any existing timeout for this song
    const existingTimeout = this.checkTimeouts.get(songTitle)
    if (existingTimeout) {
      clearTimeout(existingTimeout)
    }

    let checkCount = 0
    const maxChecks = Math.floor(this.VISIBILITY_TIMEOUT / this.CHECK_INTERVAL)

    const performCheck = async () => {
      checkCount++
      const result = await this.checkSongVisibility(songTitle, expectedCategory)

      if (result.isVisible) {
        // Song is visible - success notification
        const notification: VisibilityNotification = {
          id: notificationId,
          songTitle,
          uploadTime,
          checkTime: result.checkTime,
          isVisible: true,
          message: `"${songTitle}" is now visible in the Songs page`,
          type: 'success',
        }

        this.addNotification(notification)
        if (onUpdate) onUpdate(notification)

        // Clear the timeout
        this.checkTimeouts.delete(songTitle)
        return
      }

      if (result.error) {
        // Error during check
        const notification: VisibilityNotification = {
          id: notificationId,
          songTitle,
          uploadTime,
          checkTime: result.checkTime,
          isVisible: false,
          message: `Error checking visibility for "${songTitle}": ${result.error}`,
          type: 'error',
        }

        this.addNotification(notification)
        if (onUpdate) onUpdate(notification)

        // Continue checking despite error
      }

      if (checkCount >= maxChecks) {
        // Timeout reached - warning notification
        const notification: VisibilityNotification = {
          id: notificationId,
          songTitle,
          uploadTime,
          checkTime: result.checkTime,
          isVisible: false,
          message: `"${songTitle}" has not appeared in the Songs page within 30 seconds. It may take longer to process.`,
          type: 'warning',
        }

        this.addNotification(notification)
        if (onUpdate) onUpdate(notification)

        // Clear the timeout
        this.checkTimeouts.delete(songTitle)
        return
      }

      // Schedule next check
      const timeout = setTimeout(performCheck, this.CHECK_INTERVAL)
      this.checkTimeouts.set(songTitle, timeout)
    }

    // Start the first check after a short delay
    const initialTimeout = setTimeout(performCheck, 2000)
    this.checkTimeouts.set(songTitle, initialTimeout)

    return notificationId
  }

  // Stop monitoring a song's visibility
  stopVisibilityMonitoring(songTitle: string): void {
    const timeout = this.checkTimeouts.get(songTitle)
    if (timeout) {
      clearTimeout(timeout)
      this.checkTimeouts.delete(songTitle)
    }
  }

  // Add a notification to the list
  private addNotification(notification: VisibilityNotification): void {
    this.notifications.unshift(notification)

    // Keep only the last 10 notifications
    if (this.notifications.length > 10) {
      this.notifications = this.notifications.slice(0, 10)
    }
  }

  // Get all notifications
  getNotifications(): VisibilityNotification[] {
    return [...this.notifications]
  }

  // Get notifications for a specific song
  getNotificationsForSong(songTitle: string): VisibilityNotification[] {
    return this.notifications.filter(n => n.songTitle === songTitle)
  }

  // Clear a specific notification
  clearNotification(notificationId: string): void {
    this.notifications = this.notifications.filter(n => n.id !== notificationId)
  }

  // Clear all notifications
  clearAllNotifications(): void {
    this.notifications = []
  }

  // Manual refresh of song listings (clears music service cache)
  async refreshSongListings(): Promise<void> {
    try {
      // Clear the categories cache to force refresh
      musicService.clearCategoriesCache()

      // Force refresh categories
      await musicService.getCategoriesRefresh()
    } catch (error) {
      console.error('Error refreshing song listings:', error)
      throw new Error('Failed to refresh song listings')
    }
  }

  // Cleanup all timeouts (call when component unmounts)
  cleanup(): void {
    this.checkTimeouts.forEach(timeout => clearTimeout(timeout))
    this.checkTimeouts.clear()
  }
}

// Create and export a singleton instance
const songVisibilityService = new SongVisibilityService()
export default songVisibilityService
