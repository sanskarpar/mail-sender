"use client"

import { useState, useEffect } from "react"
import { useSession } from "next-auth/react"

interface AutomationTemplate {
  _id: string
  name: string
  enabled: boolean
  conditions: {
    senderContains?: string
    subjectContains?: string
    bodyContains?: string
  }
  response: {
    subject: string
    text?: string
    html?: string
    delay?: number
  }
  createdAt: string
  updatedAt: string
}

interface AutomationStatus {
  enabled: boolean
  lastCheck?: string
  updatedAt?: string
}

interface BackgroundServiceStatus {
  isRunning: boolean
  message: string
}

interface BackgroundServiceStatus {
  isRunning: boolean
  message: string
}

export default function AutomationPanel() {
  const { data: session } = useSession()
  const [templates, setTemplates] = useState<AutomationTemplate[]>([])
  const [automationStatus, setAutomationStatus] = useState<AutomationStatus>({ enabled: false })
  const [backgroundServiceStatus, setBackgroundServiceStatus] = useState<BackgroundServiceStatus>({ isRunning: false, message: "" })
  const [isLoading, setIsLoading] = useState(true)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<AutomationTemplate | null>(null)
  const [formData, setFormData] = useState({
    name: "",
    enabled: true,
    conditions: {
      senderContains: "",
      subjectContains: "",
      bodyContains: ""
    },
    response: {
      subject: "",
      text: "",
      html: "",
      delay: 0
    }
  })

  useEffect(() => {
    if (session?.user?.email) {
      loadTemplates()
      loadAutomationStatus()
      loadBackgroundServiceStatus()
    }
  }, [session])

  const loadTemplates = async () => {
    try {
      const response = await fetch("/api/automation-templates")
      if (response.ok) {
        const data = await response.json()
        setTemplates(data.templates)
      }
    } catch (error) {
      console.error("Failed to load templates:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const loadAutomationStatus = async () => {
    try {
      const response = await fetch("/api/automation-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status" })
      })
      if (response.ok) {
        const status = await response.json()
        setAutomationStatus(status)
      }
    } catch (error) {
      console.error("Failed to load automation status:", error)
    }
  }

  const loadBackgroundServiceStatus = async () => {
    try {
      const response = await fetch("/api/background-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "service-status" })
      })
      if (response.ok) {
        const status = await response.json()
        setBackgroundServiceStatus(status)
      }
    } catch (error) {
      console.error("Failed to load background service status:", error)
    }
  }

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    
    try {
      const response = await fetch("/api/automation-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      })

      if (response.ok) {
        await loadTemplates()
        setShowCreateForm(false)
        resetForm()
      } else {
        const error = await response.json()
        alert(`Failed to create template: ${error.error}`)
      }
    } catch (error) {
      console.error("Create template error:", error)
      alert("Failed to create template")
    }
  }

  const handleUpdateTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!editingTemplate) return

    try {
      const response = await fetch("/api/automation-templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: editingTemplate._id,
          ...formData
        })
      })

      if (response.ok) {
        await loadTemplates()
        setEditingTemplate(null)
        resetForm()
      } else {
        const error = await response.json()
        alert(`Failed to update template: ${error.error}`)
      }
    } catch (error) {
      console.error("Update template error:", error)
      alert("Failed to update template")
    }
  }

  const handleDeleteTemplate = async (templateId: string) => {
    if (!confirm("Are you sure you want to delete this automation template?")) {
      return
    }

    try {
      const response = await fetch(`/api/automation-templates?id=${templateId}`, {
        method: "DELETE"
      })

      if (response.ok) {
        await loadTemplates()
      } else {
        const error = await response.json()
        alert(`Failed to delete template: ${error.error}`)
      }
    } catch (error) {
      console.error("Delete template error:", error)
      alert("Failed to delete template")
    }
  }

  const handleToggleTemplate = async (template: AutomationTemplate) => {
    try {
      const response = await fetch("/api/automation-templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: template._id,
          enabled: !template.enabled
        })
      })

      if (response.ok) {
        await loadTemplates()
      }
    } catch (error) {
      console.error("Toggle template error:", error)
    }
  }

  const handleToggleAutomation = async () => {
    try {
      const action = automationStatus.enabled ? "stop" : "start"
      const response = await fetch("/api/automation-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      })

      if (response.ok) {
        await loadAutomationStatus()
      }
    } catch (error) {
      console.error("Toggle automation error:", error)
    }
  }

  const handleToggleBackgroundService = async () => {
    try {
      const action = backgroundServiceStatus.isRunning ? "stop-service" : "start-service"
      const response = await fetch("/api/background-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      })

      if (response.ok) {
        const result = await response.json()
        alert(result.message)
        await loadBackgroundServiceStatus()
      }
    } catch (error) {
      console.error("Toggle background service error:", error)
    }
  }

  const handleTestAutomation = async () => {
    try {
      const response = await fetch("/api/automation-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "process" })
      })

      if (response.ok) {
        const result = await response.json()
        alert(result.message)
        await loadAutomationStatus()
      } else {
        const error = await response.json()
        alert(`Test failed: ${error.error}`)
      }
    } catch (error) {
      console.error("Test automation error:", error)
      alert("Test automation failed")
    }
  }

  const resetForm = () => {
    setFormData({
      name: "",
      enabled: true,
      conditions: {
        senderContains: "",
        subjectContains: "",
        bodyContains: ""
      },
      response: {
        subject: "",
        text: "",
        html: "",
        delay: 0
      }
    })
  }

  const startEditing = (template: AutomationTemplate) => {
    setEditingTemplate(template)
    setFormData({
      name: template.name,
      enabled: template.enabled,
      conditions: {
        senderContains: template.conditions.senderContains || "",
        subjectContains: template.conditions.subjectContains || "",
        bodyContains: template.conditions.bodyContains || ""
      },
      response: {
        subject: template.response.subject,
        text: template.response.text || "",
        html: template.response.html || "",
        delay: template.response.delay || 0
      }
    })
    setShowCreateForm(true)
  }

  const cancelEditing = () => {
    setEditingTemplate(null)
    setShowCreateForm(false)
    resetForm()
  }

  if (isLoading) {
    return <div className="p-4">Loading automation settings...</div>
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Email Automation</h1>
        <div className="flex gap-2">
          <button
            onClick={handleToggleBackgroundService}
            className={`px-4 py-2 rounded ${
              backgroundServiceStatus.isRunning
                ? "bg-red-500 hover:bg-red-600 text-white"
                : "bg-green-500 hover:bg-green-600 text-white"
            }`}
          >
            {backgroundServiceStatus.isRunning ? "Stop Background Service" : "Start Background Service"}
          </button>
          <button
            onClick={handleToggleAutomation}
            className={`px-4 py-2 rounded ${
              automationStatus.enabled
                ? "bg-red-500 hover:bg-red-600 text-white"
                : "bg-green-500 hover:bg-green-600 text-white"
            }`}
          >
            {automationStatus.enabled ? "Disable User Automation" : "Enable User Automation"}
          </button>
          <button
            onClick={handleTestAutomation}
            className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded"
          >
            Test Now
          </button>
        </div>
      </div>

      {/* Automation Status */}
      <div className="mb-6 p-4 bg-gray-100 dark:bg-[var(--panel-bg)] rounded">
        <h2 className="text-lg font-semibold mb-2 text-black dark:text-white">Automation Status</h2>
        
        {/* Background Service Status */}
        <div className="mb-4">
          <h3 className="font-medium mb-2">Background Service (10-second checks)</h3>
          <div className="flex items-center gap-4">
            <span className={`px-2 py-1 rounded text-sm ${
              backgroundServiceStatus.isRunning 
                ? "bg-green-100 text-green-800" 
                : "bg-red-100 text-red-800"
            }`}>
              {backgroundServiceStatus.isRunning ? "Running" : "Stopped"}
            </span>
            <span className="text-sm text-gray-600">
              {backgroundServiceStatus.message}
            </span>
          </div>
        </div>

        {/* User Automation Status */}
        <div>
          <h3 className="font-medium mb-2 text-black dark:text-white">Your Automation Settings</h3>
          <div className="flex items-center gap-4">
            <span className={`px-2 py-1 rounded text-sm ${
              automationStatus.enabled 
                ? "bg-green-100 text-green-800" 
                : "bg-red-100 text-red-800"
            }`}>
              {automationStatus.enabled ? "Enabled" : "Disabled"}
            </span>
            {automationStatus.lastCheck && (
              <span className="text-sm text-gray-600 dark:text-[var(--muted-text)]">
                Last check: {new Date(automationStatus.lastCheck).toLocaleString()}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Templates List */}
      <div className="mb-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold text-black dark:text-white">Automation Templates</h2>
          <button
            onClick={() => setShowCreateForm(true)}
            className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded"
          >
            Create New Template
          </button>
        </div>

        {templates.length === 0 ? (
          <p className="text-gray-600 dark:text-[var(--muted-text)]">No automation templates created yet.</p>
        ) : (
          <div className="space-y-4">
            {templates.map((template) => (
              <div key={template._id} className="border rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-semibold">{template.name}</h3>
                    <span className={`px-2 py-1 rounded text-xs ${
                      template.enabled 
                        ? "bg-green-100 text-green-800" 
                            : "bg-gray-100 text-gray-800 dark:bg-[rgba(255,255,255,0.04)] dark:text-white"
                    }`}>
                      {template.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleToggleTemplate(template)}
                      className={`px-3 py-1 rounded text-sm ${
                        template.enabled
                          ? "bg-yellow-500 hover:bg-yellow-600 text-white"
                          : "bg-green-500 hover:bg-green-600 text-white"
                      }`}
                    >
                      {template.enabled ? "Disable" : "Enable"}
                    </button>
                    <button
                      onClick={() => startEditing(template)}
                      className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteTemplate(template._id)}
                      className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white rounded text-sm"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                
                <div className="text-sm text-gray-600 dark:text-[var(--muted-text)] mb-2">
                  <strong>Conditions:</strong>
                  {template.conditions.senderContains && (
                    <span className="ml-2">Sender contains: "{template.conditions.senderContains}"</span>
                  )}
                  {template.conditions.subjectContains && (
                    <span className="ml-2">Subject contains: "{template.conditions.subjectContains}"</span>
                  )}
                  {template.conditions.bodyContains && (
                    <span className="ml-2">Body contains: "{template.conditions.bodyContains}"</span>
                  )}
                  {!template.conditions.senderContains && 
                   !template.conditions.subjectContains && 
                   !template.conditions.bodyContains && (
                    <span className="ml-2">No conditions (matches all emails)</span>
                  )}
                </div>
                
                <div className="text-sm text-gray-600 dark:text-[var(--muted-text)]">
                  <strong>Reply:</strong> {template.response.subject}
                  {template.response.delay && template.response.delay > 0 && (
                    <span className="ml-2">(Delay: {template.response.delay}s)</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create/Edit Form */}
      {showCreateForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[var(--panel-bg)] dark:text-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-semibold mb-4">
              {editingTemplate ? "Edit Automation Template" : "Create Automation Template"}
            </h2>
            
            <form onSubmit={editingTemplate ? handleUpdateTemplate : handleCreateTemplate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Template Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full p-2 border rounded"
                  required
                />
              </div>

              <div>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.enabled}
                    onChange={(e) => setFormData({ ...formData, enabled: e.target.checked })}
                  />
                  <span className="text-sm font-medium">Enable this template</span>
                </label>
              </div>

              <div>
                <h3 className="text-lg font-semibold mb-2">Trigger Conditions</h3>
                <p className="text-sm text-gray-600 dark:text-[var(--muted-text)] mb-3">Leave empty to match all emails</p>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Sender contains</label>
                    <input
                      type="text"
                      value={formData.conditions.senderContains}
                      onChange={(e) => setFormData({
                        ...formData,
                        conditions: { ...formData.conditions, senderContains: e.target.value }
                      })}
                      className="w-full p-2 border rounded"
                      placeholder="e.g., @gmail.com or support"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">Subject contains</label>
                    <input
                      type="text"
                      value={formData.conditions.subjectContains}
                      onChange={(e) => setFormData({
                        ...formData,
                        conditions: { ...formData.conditions, subjectContains: e.target.value }
                      })}
                      className="w-full p-2 border rounded"
                      placeholder="e.g., urgent or meeting"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">Body contains</label>
                    <input
                      type="text"
                      value={formData.conditions.bodyContains}
                      onChange={(e) => setFormData({
                        ...formData,
                        conditions: { ...formData.conditions, bodyContains: e.target.value }
                      })}
                      className="w-full p-2 border rounded"
                      placeholder="e.g., quote or pricing"
                    />
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold mb-2">Auto-Reply Response</h3>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">Reply Subject</label>
                    <input
                      type="text"
                      value={formData.response.subject}
                      onChange={(e) => setFormData({
                        ...formData,
                        response: { ...formData.response, subject: e.target.value }
                      })}
                      className="w-full p-2 border rounded"
                      placeholder="e.g., Re: {{subject}} - Auto Reply"
                      required
                    />
                    <p className="text-xs text-gray-500 dark:text-[var(--muted-text)] mt-1">
                      Use {"{{subject}}"} for original subject, {"{{from}}"} for sender, {"{{body}}"} for original message
                    </p>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">Reply Text</label>
                    <textarea
                      value={formData.response.text}
                      onChange={(e) => setFormData({
                        ...formData,
                        response: { ...formData.response, text: e.target.value }
                      })}
                      className="w-full p-2 border rounded h-24"
                      placeholder="Your auto-reply message..."
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">HTML Reply (optional)</label>
                    <textarea
                      value={formData.response.html}
                      onChange={(e) => setFormData({
                        ...formData,
                        response: { ...formData.response, html: e.target.value }
                      })}
                      className="w-full p-2 border rounded h-24"
                      placeholder="<p>Your HTML auto-reply message...</p>"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">Delay (seconds)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.response.delay}
                      onChange={(e) => setFormData({
                        ...formData,
                        response: { ...formData.response, delay: parseInt(e.target.value) || 0 }
                      })}
                      className="w-full p-2 border rounded"
                      placeholder="0"
                    />
                    <p className="text-xs text-gray-500 dark:text-[var(--muted-text)] mt-1">
                      Delay before sending the reply (0 for immediate)
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={cancelEditing}
                  className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded"
                >
                  {editingTemplate ? "Update Template" : "Create Template"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}