"use client"

import { useSession, signOut } from "next-auth/react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import SmtpConfigForm from "@/components/smtp-config-form"
import EmailList from "@/components/email-list"
import ComposeEmail from "@/components/compose-email"
import AutomationPanel from "@/components/automation-panel"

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

export default function Home() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [hasSmtpConfig, setHasSmtpConfig] = useState<boolean | null>(null)
  const [activeTab, setActiveTab] = useState<"emails" | "compose" | "config" | "automation">("emails")
  const [replyToEmail, setReplyToEmail] = useState<Email | null>(null)

  useEffect(() => {
    if (status === "loading") return // Still loading
    if (!session) router.push("/login") // No session, redirect to login
  }, [session, status, router])

  useEffect(() => {
    if (session?.user?.email) {
      checkSmtpConfig()
    }
  }, [session])

  const checkSmtpConfig = async () => {
    try {
      const response = await fetch("/api/smtp-config")
      setHasSmtpConfig(response.ok)
      if (!response.ok && activeTab === "emails") {
        setActiveTab("config")
      }
    } catch (error) {
      setHasSmtpConfig(false)
      setActiveTab("config")
    }
  }

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Loading...</div>
      </div>
    )
  }

  if (!session) {
    return null // Will redirect
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-semibold">Mails App</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-gray-700">Welcome, {session.user?.name || session.user?.email}</span>
              <button
                onClick={() => signOut()}
                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-md text-sm font-medium"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </nav>
      
      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {/* Tab Navigation */}
          <div className="border-b border-gray-200 mb-6">
            <nav className="-mb-px flex space-x-8">
              <button
                onClick={() => setActiveTab("emails")}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === "emails"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                Emails
                {hasSmtpConfig === false && (
                  <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                    Setup Required
                  </span>
                )}
              </button>
              <button
                onClick={() => {
                  setActiveTab("compose")
                  setReplyToEmail(null) // Clear reply when switching to compose tab
                }}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === "compose"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                Compose
                {hasSmtpConfig === false && (
                  <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                    Setup Required
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("automation")}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === "automation"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                Automation
                {hasSmtpConfig === false && (
                  <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                    Setup Required
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("config")}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === "config"
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                }`}
              >
                Email Configuration
              </button>
            </nav>
          </div>

          {/* Tab Content */}
          {activeTab === "emails" && (
            <div>
              {hasSmtpConfig === false ? (
                <div className="text-center py-12">
                  <div className="mx-auto h-12 w-12 text-gray-400">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 48 48">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v20c0 4.418 7.163 8 16 8 1.381 0 2.721-.087 4-.252M8 14c0 4.418 7.163 8 16 8s16-3.582 16-8M8 14c0-4.418 7.163-8 16-8s16 3.582 16 8m0 0v14m-16-4c0 4.418 7.163 8 16 8 1.381 0 2.721-.087 4-.252" />
                    </svg>
                  </div>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No email configuration</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Get started by configuring your email settings.
                  </p>
                  <div className="mt-6">
                    <button
                      onClick={() => setActiveTab("config")}
                      className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                      Configure Email
                    </button>
                  </div>
                </div>
              ) : (
                <EmailList 
                  onReplyToEmail={(email) => {
                    setReplyToEmail(email)
                    setActiveTab("compose")
                  }} 
                />
              )}
            </div>
          )}

          {activeTab === "compose" && (
            <div>
              {hasSmtpConfig === false ? (
                <div className="text-center py-12">
                  <div className="mx-auto h-12 w-12 text-gray-400">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 48 48">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v20c0 4.418 7.163 8 16 8 1.381 0 2.721-.087 4-.252M8 14c0 4.418 7.163 8 16 8s16-3.582 16-8M8 14c0-4.418 7.163-8 16-8s16 3.582 16 8m0 0v14m-16-4c0 4.418 7.163 8 16 8 1.381 0 2.721-.087 4-.252" />
                    </svg>
                  </div>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No email configuration</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Configure your email settings to send emails.
                  </p>
                  <div className="mt-6">
                    <button
                      onClick={() => setActiveTab("config")}
                      className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                      Configure Email
                    </button>
                  </div>
                </div>
              ) : (
                <ComposeEmail 
                  replyToEmail={replyToEmail}
                  onEmailSent={() => {
                    setReplyToEmail(null)
                    // Optionally switch back to emails tab after sending
                    // setActiveTab("emails")
                  }}
                />
              )}
            </div>
          )}

          {activeTab === "automation" && (
            <div>
              {hasSmtpConfig === false ? (
                <div className="text-center py-12">
                  <div className="mx-auto h-12 w-12 text-gray-400">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 48 48">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v20c0 4.418 7.163 8 16 8 1.381 0 2.721-.087 4-.252M8 14c0 4.418 7.163 8 16 8s16-3.582 16-8M8 14c0-4.418 7.163-8 16-8s16 3.582 16 8m0 0v14m-16-4c0 4.418 7.163 8 16 8 1.381 0 2.721-.087 4-.252" />
                    </svg>
                  </div>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No email configuration</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    Configure your email settings to use automation features.
                  </p>
                  <div className="mt-6">
                    <button
                      onClick={() => setActiveTab("config")}
                      className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                      Configure Email
                    </button>
                  </div>
                </div>
              ) : (
                <AutomationPanel />
              )}
            </div>
          )}

          {activeTab === "config" && (
            <SmtpConfigForm 
              onConfigSaved={() => {
                setHasSmtpConfig(true)
                setActiveTab("emails")
              }} 
            />
          )}
        </div>
      </main>
    </div>
  )
}