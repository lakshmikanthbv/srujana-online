import React, { useState } from 'react'
import { LyricsUpload } from '../../types'
import Button from '../UI/Button'
import Card from '../UI/Card'

interface LyricsApprovalProps {
  uploads: LyricsUpload[]
  onApprove: (uploadId: string, approved: boolean, reason?: string) => void
  onRefresh: () => void
  loading?: boolean
}

const LyricsApproval: React.FC<LyricsApprovalProps> = ({
  uploads,
  onApprove,
  onRefresh,
  loading = false,
}) => {
  const [selectedUpload, setSelectedUpload] = useState<LyricsUpload | null>(
    null
  )
  const [rejectionReason, setRejectionReason] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)

  // Filter only pending uploads
  const pendingUploads = uploads.filter(upload => upload.status === 'pending')

  const handleApprove = async (upload: LyricsUpload, approved: boolean) => {
    setProcessingId(upload._id)
    try {
      await onApprove(
        upload._id,
        approved,
        approved ? undefined : rejectionReason
      )
      setSelectedUpload(null)
      setRejectionReason('')
    } finally {
      setProcessingId(null)
    }
  }

  const formatFileSize = (bytes: number): string => {
    return `${Math.round(bytes / 1024)}KB`
  }

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  if (loading) {
    return (
      <Card>
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          <span className="ml-3 text-gray-600">Loading pending uploads...</span>
        </div>
      </Card>
    )
  }

  if (pendingUploads.length === 0) {
    return (
      <Card>
        <div className="text-center py-8">
          <div className="text-gray-400 mb-4">
            <svg
              className="w-16 h-16 mx-auto"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            No Pending Uploads
          </h3>
          <p className="text-gray-500 mb-4">
            All lyrics uploads have been reviewed.
          </p>
          <Button onClick={onRefresh} variant="outline">
            Refresh
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold text-gray-900">
          Pending Lyrics Uploads ({pendingUploads.length})
        </h2>
        <Button onClick={onRefresh} variant="outline" size="sm">
          <svg
            className="w-4 h-4 mr-2"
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
          Refresh
        </Button>
      </div>

      {/* Uploads List */}
      <div className="grid gap-4">
        {pendingUploads.map(upload => (
          <Card key={upload._id} className="hover:shadow-md transition-shadow">
            <div className="p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  {/* Upload Info */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex-shrink-0">
                      <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                        <svg
                          className="w-5 h-5 text-blue-600"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10m-10 0a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V6a2 2 0 00-2-2"
                          />
                        </svg>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-medium text-gray-900 truncate">
                        {upload.songTitle}
                      </h3>
                      <div className="flex items-center gap-4 text-sm text-gray-500">
                        <span className="capitalize">
                          {upload.language} lyrics
                        </span>
                        <span>{formatFileSize(upload.fileSize)}</span>
                        <span>Uploaded {formatDate(upload.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* File Details */}
                  <div className="bg-gray-50 rounded-md p-3 mb-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">
                        File: {upload.fileName}
                      </span>
                      <span className="text-gray-500">{upload.mimeType}</span>
                    </div>
                    {upload.isReplacement && (
                      <div className="mt-2 flex items-center text-amber-600">
                        <svg
                          className="w-4 h-4 mr-1"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                          />
                        </svg>
                        <span className="text-sm">Replacement upload</span>
                      </div>
                    )}
                  </div>

                  {/* Preview Image */}
                  <div className="mb-4">
                    <img
                      src={upload.s3Url}
                      alt={`${upload.language} lyrics for ${upload.songTitle}`}
                      className="max-w-full h-auto max-h-48 object-contain bg-gray-100 rounded border cursor-pointer"
                      onClick={() => setSelectedUpload(upload)}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Click to view full size
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3">
                    <Button
                      onClick={() => handleApprove(upload, true)}
                      disabled={processingId === upload._id}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      {processingId === upload._id ? (
                        <div className="flex items-center">
                          <svg
                            className="animate-spin -ml-1 mr-2 h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                            ></circle>
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            ></path>
                          </svg>
                          Processing...
                        </div>
                      ) : (
                        <>
                          <svg
                            className="w-4 h-4 mr-2"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                          Approve
                        </>
                      )}
                    </Button>

                    <Button
                      onClick={() => {
                        setSelectedUpload(upload)
                        setRejectionReason('')
                      }}
                      variant="outline"
                      disabled={processingId === upload._id}
                      className="border-red-300 text-red-600 hover:bg-red-50"
                    >
                      <svg
                        className="w-4 h-4 mr-2"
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
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Rejection Modal */}
      {selectedUpload && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Review Upload: {selectedUpload.songTitle}
                </h3>
                <button
                  onClick={() => {
                    setSelectedUpload(null)
                    setRejectionReason('')
                  }}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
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
              </div>

              {/* Full Size Image */}
              <div className="mb-6">
                <img
                  src={selectedUpload.s3Url}
                  alt={`${selectedUpload.language} lyrics for ${selectedUpload.songTitle}`}
                  className="w-full h-auto max-h-96 object-contain bg-gray-100 rounded border"
                />
              </div>

              {/* Upload Details */}
              <div className="bg-gray-50 rounded-md p-4 mb-6">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-medium text-gray-700">Language:</span>
                    <span className="ml-2 capitalize">
                      {selectedUpload.language}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">
                      File Size:
                    </span>
                    <span className="ml-2">
                      {formatFileSize(selectedUpload.fileSize)}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">
                      File Type:
                    </span>
                    <span className="ml-2">{selectedUpload.mimeType}</span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Uploaded:</span>
                    <span className="ml-2">
                      {formatDate(selectedUpload.createdAt)}
                    </span>
                  </div>
                </div>
                {selectedUpload.isReplacement && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <div className="flex items-center text-amber-600">
                      <svg
                        className="w-4 h-4 mr-2"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                        />
                      </svg>
                      <span className="text-sm font-medium">
                        This is a replacement upload
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Rejection Reason Input */}
              <div className="mb-6">
                <label
                  htmlFor="rejectionReason"
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  Rejection Reason (optional)
                </label>
                <textarea
                  id="rejectionReason"
                  value={rejectionReason}
                  onChange={e => setRejectionReason(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  rows={3}
                  placeholder="Provide a reason for rejection (optional)..."
                />
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 justify-end">
                <Button
                  onClick={() => {
                    setSelectedUpload(null)
                    setRejectionReason('')
                  }}
                  variant="outline"
                  disabled={processingId === selectedUpload._id}
                >
                  Cancel
                </Button>

                <Button
                  onClick={() => handleApprove(selectedUpload, false)}
                  disabled={processingId === selectedUpload._id}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {processingId === selectedUpload._id ? (
                    <div className="flex items-center">
                      <svg
                        className="animate-spin -ml-1 mr-2 h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      Rejecting...
                    </div>
                  ) : (
                    'Reject Upload'
                  )}
                </Button>

                <Button
                  onClick={() => handleApprove(selectedUpload, true)}
                  disabled={processingId === selectedUpload._id}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  {processingId === selectedUpload._id ? (
                    <div className="flex items-center">
                      <svg
                        className="animate-spin -ml-1 mr-2 h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      Approving...
                    </div>
                  ) : (
                    'Approve Upload'
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default LyricsApproval
