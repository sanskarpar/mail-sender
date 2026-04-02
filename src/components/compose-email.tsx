"use client"

import { useState, useRef } from "react"

interface Email {
  id: string
  subject: string
  from: string
  date: string
  body: string
  read: boolean
  fullContent?: {
    text: string
    html: string
    attachments: number
  }
}

interface ComposeEmailProps {
  replyToEmail?: Email | null
  onEmailSent?: () => void
}

export default function ComposeEmail({ replyToEmail, onEmailSent }: ComposeEmailProps) {
  const [formData, setFormData] = useState({
    to: replyToEmail ? replyToEmail.from : "",
    subject: replyToEmail ? `Re: ${replyToEmail.subject.replace(/^Re:\s*/, "")}` : "",
    text: replyToEmail ? `\n\n--- Original Message ---\nFrom: ${replyToEmail.from}\nSubject: ${replyToEmail.subject}\nDate: ${replyToEmail.date}\n\n${replyToEmail.fullContent?.text || replyToEmail.body}` : ""
  })
  const [isHtml, setIsHtml] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    setSuccess("")

    try {
      const emailBody: any = {
        to: formData.to,
        subject: formData.subject,
      }

      if (isHtml) {
        emailBody.html = formData.text.replace(/\n/g, '<br>')
        emailBody.text = formData.text
      } else {
        emailBody.text = formData.text
      }

      // Add reply headers if this is a reply
      if (replyToEmail) {
        // Extract message ID from the original email if available
        const messageIdMatch = replyToEmail.body.match(/Message-ID:\s*<([^>]+)>/i)
        if (messageIdMatch) {
          emailBody.inReplyTo = `<${messageIdMatch[1]}>`
          emailBody.references = `<${messageIdMatch[1]}>`
        }
      }

      const response = await fetch("/api/send-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(emailBody),
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("Email sent successfully!")
        setFormData({
          to: "",
          subject: "",
          text: ""
        })
        if (onEmailSent) {
          onEmailSent()
        }
      } else {
        setError(data.error || "Failed to send email")
      }
    } catch (error) {
      setError("Failed to send email")
      console.error("Send email error:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setFormData({ ...formData, text: e.target.value })
    
    // Auto-resize textarea
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`
    }
  }

  return (
    <div className="bg-white dark:bg-[var(--panel-bg)] dark:text-white shadow rounded-lg">
      <div className="px-4 py-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium text-black dark:text-white">
            {replyToEmail ? "Reply to Email" : "Compose New Email"}
          </h3>
          {replyToEmail && (
            <span className="text-sm text-gray-500 dark:text-[var(--muted-text)]">
              Replying to: {replyToEmail.from}
            </span>
          )}
        </div>

        {error && (
            <div className="mb-4 p-4 text-sm text-red-700 bg-red-100 dark:bg-[rgba(220,38,38,0.06)] dark:text-red-300 border border-red-300 rounded-md">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-4 p-4 text-sm text-green-700 bg-green-100 dark:bg-[rgba(16,185,129,0.06)] dark:text-green-300 border border-green-300 rounded-md">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="to" className="block text-sm font-medium text-black dark:text-white">
              To
            </label>
            <input
              type="email"
              id="to"
              value={formData.to}
              onChange={(e) => setFormData({ ...formData, to: e.target.value })}
              className="mt-1 block w-full border border-gray-300 dark:border-[var(--border-color)] rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white"
              placeholder="recipient@example.com"
              required
            />
          </div>

          <div>
            <label htmlFor="subject" className="block text-sm font-medium text-black dark:text-white">
              Subject
            </label>
            <input
              type="text"
              id="subject"
              value={formData.subject}
              onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
              className="mt-1 block w-full border border-gray-300 dark:border-[var(--border-color)] rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white"
              placeholder="Email subject"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="text" className="block text-sm font-medium text-black dark:text-white">
                Message
              </label>
              <div className="flex items-center space-x-2">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={isHtml}
                    onChange={(e) => setIsHtml(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-[var(--border-color)] rounded"
                  />
                  <span className="ml-2 text-sm text-gray-600 dark:text-[var(--muted-text)]">HTML Format</span>
                </label>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              id="text"
              value={formData.text}
              onChange={handleTextareaChange}
              rows={8}
              className="mt-1 block w-full border border-gray-300 dark:border-[var(--border-color)] rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 resize-none overflow-hidden dark:bg-[var(--panel-bg)] dark:text-white"
              placeholder="Type your message here..."
              required
              style={{ minHeight: '120px' }}
            />
          </div>

          <div className="flex justify-between items-center">
              <div className="text-sm text-gray-500 dark:text-[var(--muted-text)]">
              {isHtml && "HTML formatting will be applied"}
            </div>
            <div className="flex space-x-3">
              <button
                type="button"
                onClick={() => {
                  setFormData({ to: "", subject: "", text: "" })
                  setError("")
                  setSuccess("")
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white dark:bg-[var(--panel-bg)] dark:text-white border border-gray-300 dark:border-[var(--border-color)] rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-[rgba(255,255,255,0.02)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Sending..." : "Send Email"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}