"use client"

import { useState, useEffect } from "react"

interface Email {
  id: string
  subject: string
  from: string
  date: string
  body: string
  read: boolean
  seqno?: number
  fullContent?: {
    text: string
    html: string
    attachments: number
  }
}

interface EmailListProps {
  onReplyToEmail?: (email: Email) => void
}

export default function EmailList({ onReplyToEmail }: EmailListProps) {
  const PAGE_SIZE = 10
  const [emails, setEmails] = useState<Email[]>([])
  const [filteredEmails, setFilteredEmails] = useState<Email[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [fromCache, setFromCache] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [filterType, setFilterType] = useState<"all" | "unread" | "read">("all")
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null)
  const [viewMode, setViewMode] = useState<"text" | "html">("text")
  const [currentPage, setCurrentPage] = useState(1)
  const [totalEmails, setTotalEmails] = useState(0)
  const [hasNextPage, setHasNextPage] = useState(false)

  const fetchEmails = async (page = 1, force = false) => {
    setLoading(true)
    setError("")

    try {
      const offset = (page - 1) * PAGE_SIZE
      const url = `/api/emails?limit=${PAGE_SIZE}&offset=${offset}${force ? '&force=true' : ''}`
      const response = await fetch(url)
      const data = await response.json()

      if (response.ok) {
        setEmails(data.emails || [])
        setFromCache(data.fromCache)
        setCurrentPage(page)
        setTotalEmails(data.total || 0)
        setHasNextPage(Boolean(data.hasMore))
      } else {
        setError(data.error || "Failed to fetch emails")
      }
    } catch (error) {
      setError("Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  // Filter and search emails
  useEffect(() => {
    let filtered = emails

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(email => 
        email.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
        email.from.toLowerCase().includes(searchTerm.toLowerCase()) ||
        email.body.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    // Apply read/unread filter
    if (filterType === "unread") {
      filtered = filtered.filter(email => !email.read)
    } else if (filterType === "read") {
      filtered = filtered.filter(email => email.read)
    }

    setFilteredEmails(filtered)
  }, [emails, searchTerm, filterType])

  useEffect(() => {
    fetchEmails()
  }, [])

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  if (loading && emails.length === 0) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-lg">Loading emails...</div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-[var(--panel-bg)] shadow rounded-lg">
      <div className="px-4 py-5 sm:p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
          <div>
            <h3 className="text-lg leading-6 font-medium text-black dark:text-white">
              Your Emails {fromCache && <span className="text-sm text-gray-500 dark:text-[var(--muted-text)]">(cached)</span>}
            </h3>
            <p className="text-sm text-gray-500 dark:text-[var(--muted-text)]">
              Showing page {currentPage} ({filteredEmails.length} visible of {emails.length}) from {totalEmails} total emails
              {emails.length > 0 && (
                <span className="ml-2 text-xs">
                  ({emails.filter(e => !e.read).length} unread)
                </span>
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => fetchEmails(1, true)}
              disabled={loading}
              className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <button
              onClick={() => fetchEmails(currentPage - 1)}
              disabled={loading || currentPage <= 1}
              className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] text-sm leading-4 font-medium rounded-md text-gray-700 dark:text-white bg-white dark:bg-[var(--panel-bg)] hover:bg-gray-50 dark:hover:bg-[rgba(255,255,255,0.02)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
            >
              &lt; Prev 10
            </button>
            <button
              onClick={() => fetchEmails(currentPage + 1)}
              disabled={loading || !hasNextPage}
              className="inline-flex items-center px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] text-sm leading-4 font-medium rounded-md text-gray-700 dark:text-white bg-white dark:bg-[var(--panel-bg)] hover:bg-gray-50 dark:hover:bg-[rgba(255,255,255,0.02)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
            >
              Next 10 &gt;
            </button>
          </div>
        </div>

        {/* Search and Filter Controls */}
        <div className="flex flex-col sm:flex-row gap-4 mb-4">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Search emails (subject, sender, content)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="block w-full px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] rounded-md shadow-sm placeholder-gray-400 dark:placeholder-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white sm:text-sm"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as "all" | "unread" | "read")}
                className="px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white sm:text-sm"
            >
              <option value="all">All Emails</option>
              <option value="unread">Unread Only</option>
              <option value="read">Read Only</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
            {error}
          </div>
        )}

        {filteredEmails.length === 0 && emails.length > 0 && !loading && (
          <div className="text-center py-8 text-gray-500 dark:text-[var(--muted-text)]">
            No emails match your search criteria.
          </div>
        )}

        {emails.length === 0 && !loading && !error && (
          <div className="text-center py-8 text-gray-500 dark:text-[var(--muted-text)]">
            No emails found. Make sure your SMTP configuration is correct.
          </div>
        )}

        <div className="space-y-3">
          {filteredEmails.map((email) => (
            <div
              key={email.id}
              onClick={async () => {
                // fetch full content if not already present
                if (!email.fullContent) {
                  try {
                    const res = await fetch(`/api/emails/${encodeURIComponent(email.id)}`)
                    if (res.ok) {
                      const data = await res.json()
                      const full = data.email?.fullContent || { text: data.email?.text || '', html: data.email?.html || '', attachments: data.email?.attachments || 0 }
                      // merge into email object and update state
                      const updated = { ...email, fullContent: full }
                      setEmails(prev => prev.map(e => e.id === email.id ? updated : e))
                      setSelectedEmail(updated)
                      return
                    }
                  } catch (e) {
                    // ignore and fallback to selecting existing preview
                  }
                }
                setSelectedEmail(email)
              }}
              className={`border rounded-lg p-4 hover:bg-gray-50 dark:hover:bg-[rgba(255,255,255,0.02)] cursor-pointer transition-colors ${
                email.read ? 'bg-gray-50 dark:bg-[rgba(255,255,255,0.02)]' : 'bg-white dark:bg-[var(--panel-bg)] dark:border-[var(--border-color)] border-blue-200'
              } ${selectedEmail?.id === email.id ? 'ring-2 ring-blue-500' : ''}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-2">
                    <p className={`text-sm font-medium text-black dark:text-white ${
                      !email.read ? 'font-bold' : ''
                    }`}>
                      {email.subject || 'No Subject'}
                    </p>
                    {!email.read && (
                      <span className="ml-2 inline-block w-2 h-2 bg-blue-600 rounded-full flex-shrink-0"></span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600 dark:text-[var(--muted-text)] mb-1">
                    <span className="font-medium">From:</span> {email.from}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-[var(--muted-text-2)] mb-2">
                    {formatDate(email.date)}
                  </p>
                  <p className="text-xs text-gray-600 dark:text-[var(--muted-text)] line-clamp-2">
                    {email.body}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Email Detail Modal */}
        {selectedEmail && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-3/4 lg:w-1/2 shadow-lg rounded-md bg-white dark:bg-[var(--panel-bg)] dark:text-white">
            <div className="mt-3">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-lg font-medium text-black dark:text-white pr-4">
                  {selectedEmail.subject || 'No Subject'}
                </h3>
                <button
                  onClick={() => setSelectedEmail(null)}
                  className="text-gray-400 hover:text-gray-600 dark:text-[var(--muted-text-2)] dark:hover:text-white focus:outline-none focus:text-gray-600"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              
              <div className="border-b border-gray-200 pb-4 mb-4">
                <p className="text-sm text-gray-600 mb-1">
                  <span className="font-medium">From:</span> {selectedEmail.from}
                </p>
                <p className="text-sm text-gray-600 mb-1">
                  <span className="font-medium">Date:</span> {formatDate(selectedEmail.date)}
                </p>
                <p className="text-sm text-gray-600">
                  <span className="font-medium">Status:</span> 
                  <span className={`ml-1 ${selectedEmail.read ? 'text-gray-500' : 'text-blue-600 font-medium'}`}>
                    {selectedEmail.read ? 'Read' : 'Unread'}
                  </span>
                </p>
              </div>
              
              <div className="max-h-96 overflow-y-auto">
                {selectedEmail.fullContent && selectedEmail.fullContent.attachments > 0 && (
                  <div className="mb-3 p-2 bg-blue-50 border border-blue-200 rounded">
                    <p className="text-sm text-blue-700">
                      📎 This email has {selectedEmail.fullContent.attachments} attachment(s)
                    </p>
                  </div>
                )}
                
                {selectedEmail.fullContent?.html ? (
                  <div className="border rounded p-3 bg-gray-50">
                    <div className="mb-2 flex gap-2">
                      <button 
                        onClick={() => setViewMode('text')}
                        className={`px-2 py-1 text-xs rounded ${viewMode === 'text' ? 'bg-blue-500 text-white' : 'bg-gray-200'}`}
                      >
                        Text
                      </button>
                      <button 
                        onClick={() => setViewMode('html')}
                        className={`px-2 py-1 text-xs rounded ${viewMode === 'html' ? 'bg-blue-500 text-white' : 'bg-gray-200'}`}
                      >
                        HTML
                      </button>
                    </div>
                    
                    {viewMode === 'html' ? (
                      <div 
                        className="prose max-w-none text-sm"
                        dangerouslySetInnerHTML={{ __html: selectedEmail.fullContent.html }}
                      />
                    ) : (
                      <p className="text-sm text-gray-800 whitespace-pre-wrap">
                        {selectedEmail.fullContent.text || selectedEmail.body}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">
                    {selectedEmail.fullContent?.text || selectedEmail.body}
                  </p>
                )}
              </div>
              
              <div className="mt-6 flex justify-between">
                <button
                  onClick={() => {
                    if (onReplyToEmail) {
                      onReplyToEmail(selectedEmail)
                    }
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:bg-blue-700"
                >
                  Reply
                </button>
                <button
                  onClick={() => setSelectedEmail(null)}
                  className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 focus:outline-none focus:bg-gray-400"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}