import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
} from 'react'
import { Song, MusicContextType } from '../types'
import userService from '../services/userService'
import musicService from '../services/musicService'
import { useAuth } from './AuthContext'

const MusicContext = createContext<MusicContextType | undefined>(undefined)

interface MusicProviderProps {
  children: React.ReactNode
}

export const MusicProvider: React.FC<MusicProviderProps> = ({ children }) => {
  const { user } = useAuth()
  const [currentSong, setCurrentSong] = useState<Song | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [favorites, setFavorites] = useState<string[]>([])
  const [songs, setSongs] = useState<Song[]>([])
  const [loading, setLoading] = useState(false)
  const [audioUnlocked, setAudioUnlocked] = useState(false)

  // Mobile audio unlock - required for iOS Safari and other mobile browsers
  useEffect(() => {
    const unlockAudio = () => {
      if (!audioUnlocked) {
        // Create a silent audio context to unlock audio on mobile
        const audioContext = new (window.AudioContext ||
          (window as any).webkitAudioContext)()
        if (audioContext.state === 'suspended') {
          audioContext
            .resume()
            .then(() => {
              setAudioUnlocked(true)
            })
            .catch(console.error)
        } else {
          setAudioUnlocked(true)
        }
      }
    }

    // Listen for first user interaction to unlock audio
    const events = ['touchstart', 'touchend', 'mousedown', 'keydown']
    events.forEach(event => {
      document.addEventListener(event, unlockAudio, {
        once: true,
        passive: true,
      })
    })

    return () => {
      events.forEach(event => {
        document.removeEventListener(event, unlockAudio)
      })
    }
  }, [audioUnlocked])

  const playSong = useCallback(
    (song: Song) => {
      if (currentSong?._id === song._id) {
        // Toggle play/pause for the same song
        setIsPlaying(!isPlaying)
      } else {
        // Play new song
        setCurrentSong(song)
        setIsPlaying(true)
      }
    },
    [currentSong, isPlaying]
  )

  const togglePlayPause = useCallback(() => {
    setIsPlaying(!isPlaying)
  }, [isPlaying])

  const stopPlayback = useCallback(() => {
    setIsPlaying(false)
    setCurrentSong(null)
  }, [])

  const toggleFavorite = useCallback(
    async (songId: string) => {
      if (!user) {
        console.warn('User must be logged in to manage favorites')
        return
      }

      try {
        // Optimistically update the UI
        const isFavorite = favorites.includes(songId)
        if (isFavorite) {
          setFavorites(prev => prev.filter(id => id !== songId))
        } else {
          setFavorites(prev => [...prev, songId])
        }

        // Make API call to update favorites on the server
        const updatedFavorites = await userService.toggleFavorite(
          songId,
          isFavorite
        )
        setFavorites(updatedFavorites)
      } catch (error) {
        // Revert the optimistic update on error
        console.error('Failed to toggle favorite:', error)
        // Revert the state change
        const isFavorite = favorites.includes(songId)
        if (isFavorite) {
          setFavorites(prev => [...prev, songId])
        } else {
          setFavorites(prev => prev.filter(id => id !== songId))
        }
      }
    },
    [favorites, user]
  )

  const handleSongEnd = useCallback(() => {
    setIsPlaying(false)
    // Could implement auto-play next song here in the future
  }, [])

  // Load initial data
  const loadSongs = useCallback(async () => {
    try {
      setLoading(true)
      const response = await musicService.getSongs()
      setSongs(response.songs)
    } catch (error) {
      console.error('Failed to load songs:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadFavorites = useCallback(async () => {
    if (!user) {
      setFavorites([])
      return
    }

    try {
      const userFavorites = await userService.getFavorites()
      setFavorites(userFavorites)
    } catch (error) {
      console.error('Failed to load favorites:', error)
      // Don't set loading to false here as this is not critical
    }
  }, [user])

  // Initialize data on mount
  useEffect(() => {
    loadSongs()
  }, [loadSongs])

  // Load favorites when user changes
  useEffect(() => {
    loadFavorites()
  }, [loadFavorites])

  const value: MusicContextType = {
    currentSong,
    isPlaying,
    favorites,
    songs,
    loading,
    playSong,
    toggleFavorite,
    // Additional methods for the audio player
    togglePlayPause,
    stopPlayback,
    handleSongEnd,
    loadSongs,
  }

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>
}

export const useMusic = (): MusicContextType => {
  const context = useContext(MusicContext)
  if (context === undefined) {
    throw new Error('useMusic must be used within a MusicProvider')
  }
  return context
}
