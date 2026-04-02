"use client"

import { useState, useEffect } from "react"

interface SmtpConfig {
  host: string
  port: string
  username: string
  password: string
  secure: boolean
}

interface SmtpConfigFormProps {
  onConfigSaved: () => void
}

export default function SmtpConfigForm({ onConfigSaved }: SmtpConfigFormProps) {
  const [config, setConfig] = useState<SmtpConfig>({
    host: "",
    port: "993",
    username: "",
    password: "",
    secure: true
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    setSuccess("")

    try {
      const response = await fetch("/api/smtp-config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(config),
      })

      const data = await response.json()

      if (response.ok) {
        setSuccess("SMTP configuration saved successfully!")
        onConfigSaved()
      } else {
        setError(data.error || "Failed to save configuration")
      }
    } catch (error) {
      setError("Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  const presetConfigs = {
    gmail: {
      host: "imap.gmail.com",
      port: "993",
      secure: true
    },
    outlook: {
      host: "outlook.office365.com",
      port: "993",
      secure: true
    },
    yahoo: {
      host: "imap.mail.yahoo.com",
      port: "993",
      secure: true
    }
  }

  const applyPreset = (preset: keyof typeof presetConfigs) => {
    setConfig(prev => ({
      ...prev,
      ...presetConfigs[preset]
    }))
  }

  return (
    <div className="max-w-md mx-auto bg-white dark:bg-[var(--panel-bg)] dark:text-white p-6 rounded-lg shadow">
      <h2 className="text-xl font-bold mb-4">Email Configuration</h2>
      
      <div className="mb-4">
        <label className="block text-sm font-medium text-black dark:text-white mb-2">
          Quick Setup:
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => applyPreset("gmail")}
            className="px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200 dark:bg-[rgba(59,130,246,0.12)] dark:text-white"
          >
            Gmail
          </button>
          <button
            type="button"
            onClick={() => applyPreset("outlook")}
            className="px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
          >
            Outlook
          </button>
          <button
            type="button"
            onClick={() => applyPreset("yahoo")}
            className="px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
          >
            Yahoo
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-black dark:text-white">
            IMAP Host
          </label>
          <input
            type="text"
            required
            className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white"
            placeholder="e.g., imap.gmail.com"
            value={config.host}
            onChange={(e) => setConfig(prev => ({ ...prev, host: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-black dark:text-white">
            Port
          </label>
          <input
            type="number"
            required
            className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white"
            value={config.port}
            onChange={(e) => setConfig(prev => ({ ...prev, port: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-black dark:text-white">
            Email Address
          </label>
          <input
            type="email"
            required
            className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white"
            placeholder="your.email@example.com"
            value={config.username}
            onChange={(e) => setConfig(prev => ({ ...prev, username: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-black dark:text-white">
            Password / App Password
          </label>
          <input
            type="password"
            required
            className="mt-1 block w-full px-3 py-2 border border-gray-300 dark:border-[var(--border-color)] rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-[var(--panel-bg)] dark:text-white"
            placeholder="Your email password or app password"
            value={config.password}
            onChange={(e) => setConfig(prev => ({ ...prev, password: e.target.value }))}
          />
          <p className="text-xs text-gray-500 dark:text-[var(--muted-text)] mt-1">
            For Gmail, use an App Password instead of your regular password
          </p>
        </div>

        <div className="flex items-center">
          <input
            type="checkbox"
            id="secure"
            checked={config.secure}
            onChange={(e) => setConfig(prev => ({ ...prev, secure: e.target.checked }))}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 dark:border-[var(--border-color)] rounded"
          />
          <label htmlFor="secure" className="ml-2 block text-sm text-black dark:text-white">
            Use SSL/TLS
          </label>
        </div>

        {error && (
          <div className="text-red-600 text-sm">{error}</div>
        )}

        {success && (
          <div className="text-green-600 text-sm">{success}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
        >
          {loading ? "Saving..." : "Save Configuration"}
        </button>
      </form>
    </div>
  )
}