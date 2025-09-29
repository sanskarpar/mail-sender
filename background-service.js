const { MongoClient } = require("mongodb")
require("dotenv").config({ path: ".env.local" })

const automationService = require("./src/lib/automation-service.ts")

console.log("Starting email automation background service...")

// Start the automation service
automationService.default.start()

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nReceived SIGINT. Shutting down gracefully...')
  automationService.default.stop()
  process.exit(0)
})

process.on('SIGTERM', () => {
  console.log('\nReceived SIGTERM. Shutting down gracefully...')
  automationService.default.stop()
  process.exit(0)
})

console.log("Background service is running. Press Ctrl+C to stop.")