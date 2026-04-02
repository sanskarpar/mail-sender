import { MongoClient } from "mongodb"
import CryptoJS from "crypto-js"
import Imap from "imap"
import { simpleParser } from "mailparser"
import nodemailer from "nodemailer"

const client = new MongoClient(process.env.MONGODB_URI!)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "your-secret-key"
const CHECK_INTERVAL = 10000 // 10 seconds

interface ProcessedEmail {
  id: string
  subject: string
  from: string
  fromAddress?: string
  date: Date
  body: string
  messageId: string
  references?: string
  inReplyTo?: string
}

// Store for tracking processed emails to avoid duplicates
const processedEmails = new Set<string>()
let isRunning = false

class AutomationService {
  private intervalId: NodeJS.Timeout | null = null
  private isProcessing = false

  async start() {
    if (this.intervalId) {
      console.log("Automation service is already running")
      return
    }

    console.log("Starting email automation service...")
    isRunning = true
    
    // Run immediately, then every 10 seconds
    await this.processAutomations()
    
    this.intervalId = setInterval(async () => {
      try {
        await this.processAutomations()
      } catch (error) {
        console.error("Automation process error:", error)
      }
    }, CHECK_INTERVAL)

    console.log(`Automation service started with ${CHECK_INTERVAL}ms interval`)
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
      isRunning = false
      console.log("Automation service stopped")
    }
  }

  isRunning() {
    return isRunning
  }

  private async processAutomations() {
    if (this.isProcessing) {
      console.log("Skipping automation cycle because previous cycle is still running")
      return
    }

    try {
      this.isProcessing = true
      await client.connect()
      
      // Get all users with enabled automation
      const automationStatus = client.db("mails").collection("automation_status")
      const enabledUsers = await automationStatus.find({ enabled: true }).toArray()

      if (enabledUsers.length === 0) {
        console.log(`[${new Date().toISOString()}] No users with automation enabled`)
        return
      }

      console.log(`[${new Date().toISOString()}] Processing automation for ${enabledUsers.length} users`)

      // Process each user's automation
      for (const userStatus of enabledUsers) {
        try {
          await this.processUserAutomation(userStatus.userId)
          
          // Update last check time
          await automationStatus.updateOne(
            { userId: userStatus.userId },
            { $set: { lastCheck: new Date() } }
          )
        } catch (error) {
          console.error(`Error processing automation for user ${userStatus.userId}:`, error)
        }
      }

    } catch (error) {
      console.error("Process automations error:", error)
    } finally {
      this.isProcessing = false
      try {
        await client.close()
      } catch (error) {
        console.error("MongoDB close error:", error)
      }
    }
  }

  private async processUserAutomation(userId: string) {
    try {
      // Get user's SMTP config
      const smtpConfigs = client.db("mails").collection("smtp_configs")
      const config = await smtpConfigs.findOne({ userId })
      
      if (!config) {
        console.log(`No SMTP config found for user ${userId}`)
        return
      }

      // Get user's automation templates
      const templates = client.db("mails").collection("automation_templates")
      const userTemplates = await templates.find({ 
        userId, 
        enabled: true 
      }).toArray()

      if (userTemplates.length === 0) {
        return // No active templates
      }

      // Check for new emails with timeout protection
      console.log(`Checking emails for user ${userId}...`)
      let fetchTimeout: NodeJS.Timeout | null = null
      const newEmails = await Promise.race([
        this.fetchNewEmails(config),
        new Promise<ProcessedEmail[]>((resolve) => {
          fetchTimeout = setTimeout(() => {
            console.log(`Email fetch timeout for user ${userId}`)
            resolve([])
          }, 30000) // 30 second timeout for the whole operation
        })
      ])

      if (fetchTimeout) {
        clearTimeout(fetchTimeout)
      }
      
      if (newEmails.length === 0) {
        console.log(`No new emails found for user ${userId}`)
        return
      }

      console.log(`Found ${newEmails.length} new emails for user ${userId}`)

      // Process each new email against automation templates
      let repliesSent = 0
      for (const email of newEmails) {
        let matchedTemplate = false
        try {
          for (const template of userTemplates) {
            if (this.shouldAutoReply(email, template)) {
              matchedTemplate = true
              console.log(`Sending automated reply for email "${email.subject}" using template "${template.name}"`)
              
              const result = await this.sendAutomatedReply(email, template, config)
              
              if (result.success) {
                repliesSent++
                console.log(`Automated reply sent successfully: ${result.messageId}`)
              } else {
                console.error(`Failed to send automated reply: ${result.error}`)
              }
              
              // Add delay if specified
              if (template.response.delay && template.response.delay > 0) {
                await new Promise(resolve => setTimeout(resolve, template.response.delay * 1000))
              }
              
              break // Only send one automated reply per email
            }
          }

          if (!matchedTemplate) {
            console.log(`No automation template matched email "${email.subject}" from ${email.from}`)
          }
        } catch (emailError) {
          console.error(`Error processing email ${email.id}:`, emailError)
        }
      }

      console.log(`Automation summary for ${userId}: ${newEmails.length} emails checked, ${repliesSent} replies sent`)
    } catch (error) {
      console.error(`Error in processUserAutomation for ${userId}:`, error)
    }
  }

  private async fetchNewEmails(config: any): Promise<ProcessedEmail[]> {
    return new Promise((resolve, reject) => {
      const emails: ProcessedEmail[] = []
      let connectionTimeout: NodeJS.Timeout | null = null

      // Decrypt password
      const bytes = CryptoJS.AES.decrypt(config.password, ENCRYPTION_KEY)
      const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8)

      const imapClient = new Imap({
        user: config.username,
        password: decryptedPassword,
        host: config.host,
        port: config.port,
        tls: config.secure,
        tlsOptions: { 
          rejectUnauthorized: false,
          servername: config.host
        },
        connTimeout: 10000, // 10 second connection timeout
        authTimeout: 5000,  // 5 second auth timeout
        keepalive: false    // Disable keepalive to prevent hanging connections
      })

      imapClient.once('ready', () => {
        if (connectionTimeout) {
          clearTimeout(connectionTimeout)
          connectionTimeout = null
        }

        imapClient.openBox('INBOX', false, (err, box) => {
          if (err) {
            console.error('IMAP openBox error:', err)
            imapClient.end()
            reject(err)
            return
          }

          // IMAP SINCE is day-granular; combine with UNSEEN and fetch only latest few.
          imapClient.search(["UNSEEN"], (err, results) => {
            if (err) {
              console.error('IMAP search error:', err)
              imapClient.end()
              resolve([]) // Return empty array instead of rejecting
              return
            }

            if (!results || results.length === 0) {
              imapClient.end()
              resolve([])
              return
            }

            const fetch = imapClient.fetch(results.slice(-3), { // Get last 3 emails max
              bodies: '',
              struct: true
            })

            let processedCount = 0
            const totalResults = Math.min(results.length, 3)

            fetch.on('message', (msg) => {
              let emailData = ''
              
              msg.on('body', (stream) => {
                stream.on('data', (chunk) => {
                  emailData += chunk.toString('utf8')
                })
              })

              msg.once('end', async () => {
                try {
                  const parsed = await simpleParser(emailData)
                  
                  const email: ProcessedEmail = {
                    id: parsed.messageId || `temp-${Date.now()}-${Math.random()}`,
                    subject: parsed.subject || 'No Subject',
                    from: parsed.from?.text || 'Unknown',
                    fromAddress: parsed.from?.value?.[0]?.address || undefined,
                    date: parsed.date || new Date(),
                    body: parsed.text || parsed.html || '',
                    messageId: parsed.messageId || '',
                    references: Array.isArray(parsed.references) ? parsed.references.join(' ') : parsed.references,
                    inReplyTo: parsed.inReplyTo
                  }

                  // Check if we've already processed this email
                  if (!processedEmails.has(email.id)) {
                    emails.push(email)
                    processedEmails.add(email.id)
                    
                    // Clean up old processed emails (keep only last 1000)
                    if (processedEmails.size > 1000) {
                      const emailsArray = Array.from(processedEmails)
                      processedEmails.clear()
                      emailsArray.slice(-500).forEach(id => processedEmails.add(id))
                    }
                  }
                } catch (parseError) {
                  console.error('Email parsing error:', parseError)
                }

                processedCount++
                if (processedCount >= totalResults) {
                  imapClient.end()
                  resolve(emails)
                }
              })
            })

            fetch.once('end', () => {
              setTimeout(() => {
                imapClient.end()
                resolve(emails)
              }, 1000) // Give it 1 second to finish processing
            })

            fetch.once('error', (err) => {
              console.error('IMAP fetch error:', err)
              imapClient.end()
              resolve([]) // Return empty array instead of rejecting
            })
          })
        })
      })

      imapClient.once('error', (err: Error) => {
        console.error('IMAP error:', err)
        if (connectionTimeout) {
          clearTimeout(connectionTimeout)
        }
        imapClient.end()
        resolve([]) // Return empty array instead of rejecting to prevent service from stopping
      })

      imapClient.once('end', () => {
        if (connectionTimeout) {
          clearTimeout(connectionTimeout)
        }
      })

      try {
        imapClient.connect()
      } catch (connectError) {
        console.error('IMAP connect error:', connectError)
        resolve([])
        return
      }

      // Set a timeout to avoid hanging connections
      connectionTimeout = setTimeout(() => {
        console.log('IMAP connection timeout, ending connection')
        imapClient.end()
        resolve([]) // Return empty array instead of rejecting
      }, 12000) // 12 second timeout
    })
  }

  private shouldAutoReply(email: ProcessedEmail, template: any): boolean {
    const conditions = template.conditions
    const senderHaystack = `${email.from} ${email.fromAddress || ""}`.toLowerCase()
    
    // Check sender condition
    if (conditions.senderContains) {
      if (!senderHaystack.includes(conditions.senderContains.toLowerCase())) {
        return false
      }
    }

    // Check subject condition
    if (conditions.subjectContains) {
      if (!email.subject.toLowerCase().includes(conditions.subjectContains.toLowerCase())) {
        return false
      }
    }

    // Check body condition
    if (conditions.bodyContains) {
      if (!email.body.toLowerCase().includes(conditions.bodyContains.toLowerCase())) {
        return false
      }
    }

    return true
  }

  private async sendAutomatedReply(
    email: ProcessedEmail, 
    template: any, 
    config: any
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      // Decrypt password
      const bytes = CryptoJS.AES.decrypt(config.password, ENCRYPTION_KEY)
      const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8)

      // Create SMTP transporter
      let smtpPort = 587
      let smtpHost = config.host

      // Convert common IMAP hosts to SMTP hosts
      if (config.host.includes('imap.gmail.com')) {
        smtpHost = 'smtp.gmail.com'
        smtpPort = 587
      } else if (config.host.includes('imap.outlook.com') || config.host.includes('outlook.office365.com')) {
        smtpHost = 'smtp-mail.outlook.com'
        smtpPort = 587
      } else if (config.host.includes('imap.yahoo.com')) {
        smtpHost = 'smtp.mail.yahoo.com'
        smtpPort = 587
      } else {
        smtpHost = config.host.replace('imap.', 'smtp.')
      }

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: config.username,
          pass: decryptedPassword,
        },
        tls: {
          rejectUnauthorized: false
        }
      })

      // Prepare email options
      const mailOptions: any = {
        from: config.username,
        to: email.fromAddress || email.from,
        subject: template.response.subject.replace('{{subject}}', email.subject),
      }

      // Add text or HTML content
      if (template.response.html) {
        mailOptions.html = template.response.html
          .replace('{{subject}}', email.subject)
          .replace('{{from}}', email.from)
          .replace('{{body}}', email.body)
      }
      
      if (template.response.text) {
        mailOptions.text = template.response.text
          .replace('{{subject}}', email.subject)
          .replace('{{from}}', email.from)
          .replace('{{body}}', email.body)
      }

      // Add reply headers
      if (email.messageId) {
        mailOptions.inReplyTo = email.messageId
      }
      if (email.references) {
        mailOptions.references = email.references + ' ' + email.messageId
      } else if (email.messageId) {
        mailOptions.references = email.messageId
      }

      // Send email
      const info = await transporter.sendMail(mailOptions)

      // Store automated reply in database
      const automatedReplies = client.db("mails").collection("automated_replies")
      await automatedReplies.insertOne({
        userId: template.userId,
        templateId: template._id,
        originalEmailId: email.id,
        originalFrom: email.from,
        originalSubject: email.subject,
        replyMessageId: info.messageId,
        sentAt: new Date()
      })

      return {
        success: true,
        messageId: info.messageId
      }

    } catch (error) {
      console.error("Send automated reply error:", error)
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  }
}

// Export the service instance
const automationService = new AutomationService()

// Start the service when the module is loaded (for development)
if (process.env.NODE_ENV !== 'production') {
  // In development, you can manually start the service
  console.log("Automation service module loaded")
}

export default automationService