import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import SongVisibilityNotifications from '../components/Admin/SongVisibilityNotifications'
import AddSongForm from '../components/Music/AddSongForm'
import { useAuth } from '../contexts'
import adminService from '../services/adminService'
import songVisibilityService, {
    VisibilityNotification,
} from '../services/songVisibilityService'

interface DashboardStats {
  totalSongs: number
  activeSongs: number
  inactiveSongs: number
  totalUsers: number
}

const AdminPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<
    'overview' | 'songs' | 'users'
  >('overview')
  const [stats, setStats] = useState<DashboardStats>({
    totalSongs: 0,
    activeSongs: 0,
    inactiveSongs: 0,
    totalUsers: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)



  // Song management state
  const [songs, setSongs] = useState<any[]>([])
  const [songsLoading, setSongsLoading] = useState(false)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingSong, setEditingSong] = useState<any | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pagination, setPagination] = useState<any>(null)

  // Enhanced form state
  const [enhancedFormData, setEnhancedFormData] = useState({
    title: '',
    category: '',
    description: '',
    tags: [] as string[],
    lastUpdatedDate: new Date(),
  })

  // Song visibility monitoring state
  const [visibilityNotifications, setVisibilityNotifications] = useState<
    VisibilityNotification[]
  >([])
  const [isRefreshingListings, setIsRefreshingListings] = useState(false)

  useEffect(() => {
    if (user && user.role !== 'admin') {
      navigate('/')
      return
    }
  }, [user, navigate])

  // Cleanup visibility monitoring on unmount
  useEffect(() => {
    return () => {
      songVisibilityService.cleanup()
    }
  }, [])

  useEffect(() => {
    const loadStats = async () => {
      try {
        setLoading(true)
        const dashboardStats = await adminService.getDashboardStats()
        setStats(dashboardStats)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load dashboard stats'
        )
      } finally {
        setLoading(false)
      }
    }

    if (user?.role === 'admin') {
      loadStats()
    }
  }, [user])

  // Load songs when songs tab is active
  useEffect(() => {
    if (activeTab === 'songs' && user?.role === 'admin') {
      loadSongs(1)
    }
  }, [activeTab, user])

  // Reload songs when search/filter changes
  useEffect(() => {
    if (activeTab === 'songs' && user?.role === 'admin') {
      const timeoutId = setTimeout(() => {
        loadSongs(1)
      }, 500) // Debounce search

      return () => clearTimeout(timeoutId)
    }
  }, [searchTerm, selectedCategory, activeTab, user])





  // Song management functions
  const loadSongs = async (page = 1) => {
    try {
      setSongsLoading(true)
      setError(null)
      const response = await adminService.getAllSongs({
        search: searchTerm || undefined,
        category: selectedCategory || undefined,
        page,
        limit: 10,
        includeInactive: true,
      })
      setSongs(response.songs)
      setPagination(response.pagination)
      setCurrentPage(page)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load songs')
    } finally {
      setSongsLoading(false)
    }
  }

  const handleEnhancedFormSubmit = async (formData: any) => {
    try {
      // Use the enhanced song creation endpoint
      const enhancedSongData = {
        title: formData.title,
        titleKannada: formData.titleKannada,
        category: formData.category,
        description: formData.description,
        tags: formData.tags || [],
        youtubeUrl: formData.youtubeUrl,
        songFile: formData.songFile,
        lyricsFile: formData.lyricsFile,
        thumbnailFile: formData.thumbnailFile,
      }

      if (editingSong) {
        // For editing, we'll need to implement an enhanced update endpoint later
        // For now, fall back to basic update with mapped data
        const mappedCategory =
          formData.category === 'Bhava Geete'
            ? ('Classical' as const)
            : formData.category === 'Janapada Geete'
              ? ('Folk' as const)
              : formData.category === 'Devara Naama'
                ? ('Devotional' as const)
                : formData.category === 'Tatva Geete'
                  ? ('Classical' as const)
                  : formData.category === 'Desha Bhakti Geete'
                    ? ('Folk' as const)
                    : ('Classical' as const)

        const basicSongData = {
          title: formData.title,
          artist: editingSong.artist || 'Unknown',
          category: mappedCategory,
          lyrics: formData.description || '',
          audioUrl: editingSong.audioUrl || '',
          duration: editingSong.duration,
        }
        await adminService.updateSong(editingSong._id, basicSongData)
      } else {
        await adminService.createEnhancedSong(enhancedSongData)

        // Start visibility monitoring for new songs
        const mappedCategory =
          formData.category === 'Bhava Geete'
            ? 'Classical'
            : formData.category === 'Janapada Geete'
              ? 'Folk'
              : formData.category === 'Devara Naama'
                ? 'Devotional'
                : formData.category === 'Tatva Geete'
                  ? 'Classical'
                  : formData.category === 'Desha Bhakti Geete'
                    ? 'Folk'
                    : 'Classical'

        songVisibilityService.startVisibilityMonitoring(
          formData.title,
          mappedCategory,
          notification => {
            setVisibilityNotifications(prev => {
              const existing = prev.find(n => n.id === notification.id)
              if (existing) {
                return prev.map(n =>
                  n.id === notification.id ? notification : n
                )
              }
              return [notification, ...prev]
            })
          }
        )
      }

      // Reset form and reload songs
      setEnhancedFormData({
        title: '',
        category: '',
        description: '',
        tags: [],
        lastUpdatedDate: new Date(),
      })
      setShowCreateForm(false)
      setEditingSong(null)
      await loadSongs(currentPage)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save song')
    }
  }

  const handleEdit = (song: any) => {
    // Map existing song data to enhanced form structure
    const mappedCategory =
      song.category === 'Classical'
        ? 'Bhava Geete'
        : song.category === 'Folk'
          ? 'Janapada Geete'
          : song.category === 'Devotional'
            ? 'Devara Naama'
            : 'Others'

    setEnhancedFormData({
      title: song.title,
      category: mappedCategory,
      description: song.lyrics || '',
      tags: [], // Will be enhanced in future tasks
      lastUpdatedDate: new Date(),
    })
    setEditingSong(song)
    setShowCreateForm(true)
  }

  const handleToggleStatus = async (songId: string) => {
    try {
      await adminService.toggleSongStatus(songId)
      await loadSongs(currentPage)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to toggle song status'
      )
    }
  }

  const resetForm = () => {
    setEnhancedFormData({
      title: '',
      category: '',
      description: '',
      tags: [],
      lastUpdatedDate: new Date(),
    })
    setShowCreateForm(false)
    setEditingSong(null)
  }

  // Song visibility notification handlers
  const handleClearNotification = (notificationId: string) => {
    songVisibilityService.clearNotification(notificationId)
    setVisibilityNotifications(prev =>
      prev.filter(n => n.id !== notificationId)
    )
  }

  const handleClearAllNotifications = () => {
    songVisibilityService.clearAllNotifications()
    setVisibilityNotifications([])
  }

  const handleRefreshListings = async () => {
    try {
      setIsRefreshingListings(true)
      await songVisibilityService.refreshSongListings()

      // Show success notification
      const refreshNotification: VisibilityNotification = {
        id: `refresh-${Date.now()}`,
        songTitle: 'System',
        uploadTime: Date.now(),
        checkTime: Date.now(),
        isVisible: true,
        message: 'Song listings have been refreshed successfully',
        type: 'success',
      }

      setVisibilityNotifications(prev => [refreshNotification, ...prev])

      // Auto-clear this notification after 3 seconds
      setTimeout(() => {
        handleClearNotification(refreshNotification.id)
      }, 3000)
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to refresh listings'
      setError(errorMessage)

      // Show error notification
      const errorNotification: VisibilityNotification = {
        id: `refresh-error-${Date.now()}`,
        songTitle: 'System',
        uploadTime: Date.now(),
        checkTime: Date.now(),
        isVisible: false,
        message: `Failed to refresh listings: ${errorMessage}`,
        type: 'error',
      }

      setVisibilityNotifications(prev => [errorNotification, ...prev])
    } finally {
      setIsRefreshingListings(false)
    }
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>

        <div className="bg-white rounded-lg shadow-sm p-8 text-center">
          <div className="mb-4">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-700 mb-4">
            Login Required
          </h2>
          <p className="text-gray-600 mb-6">
            Please log in with an admin account to access the dashboard.
          </p>
          <button
            onClick={() => navigate('/login')}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Go to Login
          </button>
        </div>
      </div>
    )
  }

  if (user.role !== 'admin') {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>

        <div className="bg-white rounded-lg shadow-sm p-8 text-center">
          <div className="mb-4">
            <svg
              className="mx-auto h-12 w-12 text-red-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728L18.364 5.636M5.636 18.364l12.728-12.728"
              />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-gray-700 mb-4">
            Access Denied
          </h2>
          <p className="text-gray-600 mb-6">
            You need administrator privileges to access this page.
          </p>
          <button
            onClick={() => navigate('/')}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Go to Home
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
          <div className="flex items-center gap-2 mt-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
              <svg
                className="w-3 h-3 mr-1"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clipRule="evenodd"
                />
              </svg>
              Enhanced Features Active
            </span>
            <span className="text-xs text-gray-500">
              File uploads, YouTube integration, and advanced validation enabled
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z"
              clipRule="evenodd"
            />
          </svg>
          Welcome, {user.name}
        </div>
      </div>

      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'overview', label: 'Overview', icon: '📊' },
            { id: 'songs', label: 'Upload Song', icon: '🎵' },
            { id: 'users', label: 'Users', icon: '👥' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-2 px-1 border-b-2 font-medium text-sm transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <span className="mr-2">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex">
            <svg
              className="w-5 h-5 text-red-400"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                clipRule="evenodd"
              />
            </svg>
            <p className="ml-3 text-sm text-red-700">{error}</p>
          </div>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {loading ? (
            <div className="bg-white rounded-lg shadow-sm p-8 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <p className="text-gray-600">Loading dashboard statistics...</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="bg-white rounded-lg shadow-sm p-6">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-blue-500 rounded-md flex items-center justify-center">
                        <svg
                          className="w-5 h-5 text-white"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M18 3a1 1 0 00-1.447-.894L8.763 6H5a3 3 0 000 6h.28l1.771 5.316A1 1 0 008 18h1a1 1 0 001-1v-4.382l6.553 3.276A1 1 0 0018 15V3z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">
                          Total Songs
                        </dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {stats.totalSongs}
                        </dd>
                        <dd className="text-xs text-blue-600 mt-1">
                          Enhanced management enabled
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-lg shadow-sm p-6">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-green-500 rounded-md flex items-center justify-center">
                        <svg
                          className="w-5 h-5 text-white"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">
                          Active Songs
                        </dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {stats.activeSongs}
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>



                <div className="bg-white rounded-lg shadow-sm p-6">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-purple-500 rounded-md flex items-center justify-center">
                        <svg
                          className="w-5 h-5 text-white"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-6-3a2 2 0 11-4 0 2 2 0 014 0zm-2 4a5 5 0 00-4.546 2.916A5.986 5.986 0 0010 16a5.986 5.986 0 004.546-2.084A5 5 0 0010 11z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">
                          Total Users
                        </dt>
                        <dd className="text-lg font-medium text-gray-900">
                          {stats.totalUsers}
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">
                  Enhanced Admin Features
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <button
                    onClick={() => setActiveTab('songs')}
                    className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-left"
                  >
                    <div className="flex items-center">
                      <div className="w-8 h-8 bg-blue-100 rounded-md flex items-center justify-center mr-3">
                        <svg
                          className="w-5 h-5 text-blue-600"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                      <div>
                        <h4 className="font-medium text-gray-900">
                          Upload Song
                        </h4>
                        <p className="text-sm text-gray-500">
                          Add songs with files, YouTube URLs, and lyrics
                        </p>
                      </div>
                    </div>
                  </button>



                  <button
                    onClick={() => setActiveTab('users')}
                    className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-left"
                  >
                    <div className="flex items-center">
                      <div className="w-8 h-8 bg-purple-100 rounded-md flex items-center justify-center mr-3">
                        <svg
                          className="w-5 h-5 text-purple-600"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
                        </svg>
                      </div>
                      <div>
                        <h4 className="font-medium text-gray-900">
                          Manage Users
                        </h4>
                        <p className="text-sm text-gray-500">
                          View and manage users
                        </p>
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'songs' && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-medium text-gray-900">Upload Song</h3>
              <p className="text-sm text-gray-600 mt-1">
                Manage songs with multiple content types: files, YouTube URLs,
                and lyrics
              </p>
            </div>
            <button
              onClick={() => setShowCreateForm(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v16m8-8H4"
                />
              </svg>
              Upload Song
            </button>
          </div>

          {/* Song Visibility Notifications */}
          {visibilityNotifications.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm p-4">
              <SongVisibilityNotifications
                notifications={visibilityNotifications}
                onClearNotification={handleClearNotification}
                onClearAll={handleClearAllNotifications}
                onRefreshListings={handleRefreshListings}
                isRefreshing={isRefreshingListings}
              />
            </div>
          )}

          {/* Filters */}
          <div className="bg-white rounded-lg shadow-sm p-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Search
                </label>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search by title or artist..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category
                </label>
                <select
                  value={selectedCategory}
                  onChange={e => setSelectedCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">All Categories</option>
                  <option value="Classical">Classical</option>
                  <option value="Folk">Folk</option>
                  <option value="Devotional">Devotional</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  onClick={() => loadSongs(1)}
                  className="bg-gray-100 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-2"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  Load Songs
                </button>
              </div>
            </div>
          </div>

          {/* Songs List */}
          {songsLoading ? (
            <div className="bg-white rounded-lg shadow-sm p-8 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <p className="text-gray-600">Loading songs...</p>
            </div>
          ) : songs.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm p-8 text-center">
              <div className="mb-4">
                <svg
                  className="mx-auto h-12 w-12 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                No Songs Found
              </h3>
              <p className="text-gray-600">
                No songs match your current filters.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Song
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Category
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Duration
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {songs.map(song => (
                      <tr key={song._id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {song.title}
                            </div>
                            <div className="text-sm text-gray-500">
                              by {song.artist}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              song.category === 'Classical'
                                ? 'bg-blue-100 text-blue-800'
                                : song.category === 'Folk'
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {song.category}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              song.isActive
                                ? 'bg-green-100 text-green-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {song.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {song.duration
                            ? `${Math.floor(song.duration / 60)}:${(song.duration % 60).toString().padStart(2, '0')}`
                            : 'N/A'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                          <button
                            onClick={() => handleEdit(song)}
                            className="text-blue-600 hover:text-blue-900"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleToggleStatus(song._id)}
                            className={`${song.isActive ? 'text-red-600 hover:text-red-900' : 'text-green-600 hover:text-green-900'}`}
                          >
                            {song.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {pagination && pagination.totalPages > 1 && (
                <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200 sm:px-6">
                  <div className="flex-1 flex justify-between sm:hidden">
                    <button
                      onClick={() => loadSongs(currentPage - 1)}
                      disabled={!pagination.hasPrevPage}
                      className="relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => loadSongs(currentPage + 1)}
                      disabled={!pagination.hasNextPage}
                      className="ml-3 relative inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                  <div className="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm text-gray-700">
                        Showing{' '}
                        <span className="font-medium">
                          {(currentPage - 1) * pagination.itemsPerPage + 1}
                        </span>{' '}
                        to{' '}
                        <span className="font-medium">
                          {Math.min(
                            currentPage * pagination.itemsPerPage,
                            pagination.totalItems
                          )}
                        </span>{' '}
                        of{' '}
                        <span className="font-medium">
                          {pagination.totalItems}
                        </span>{' '}
                        results
                      </p>
                    </div>
                    <div>
                      <nav className="relative z-0 inline-flex rounded-md shadow-sm -space-x-px">
                        <button
                          onClick={() => loadSongs(currentPage - 1)}
                          disabled={!pagination.hasPrevPage}
                          className="relative inline-flex items-center px-2 py-2 rounded-l-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Previous
                        </button>
                        <button
                          onClick={() => loadSongs(currentPage + 1)}
                          disabled={!pagination.hasNextPage}
                          className="relative inline-flex items-center px-2 py-2 rounded-r-md border border-gray-300 bg-white text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Next
                        </button>
                      </nav>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Enhanced Add Song Form Modal */}
          {showCreateForm && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
              <AddSongForm
                initialData={enhancedFormData}
                onSubmit={handleEnhancedFormSubmit}
                onCancel={resetForm}
                isEditing={!!editingSong}
              />
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <div className="bg-white rounded-lg shadow-sm p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            User Management
          </h3>
          <p className="text-gray-600">
            User management interface will be implemented in future updates.
          </p>
        </div>
      )}
    </div>
  )
}

export default AdminPage
