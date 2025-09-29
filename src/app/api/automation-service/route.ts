import { NextRequest, NextResponse } from "next/server"
import { MongoClient, ObjectId } from "mongodb"
import CryptoJS from "crypto-js"
import Imap from "imap"
import { simpleParser } from "mailparser"
import nodemailer from "nodemailer"
import { auth } from "../../../../auth"

const client = new MongoClient(process.env.MONGODB_URI!)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "your-secret-key"

interface ProcessedEmail {
  id: string
  subject: string
  from: string
  date: Date
  body: string
  messageId: string
  references?: string
  inReplyTo?: string
}

interface AutomationTemplate {
  _id: ObjectId
  userId: string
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
  createdAt: Date
  updatedAt: Date
}

// Store for tracking processed emails to avoid duplicates
const processedEmails = new Set<string>()

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const { action } = await request.json()

    if (action === "start") {
      // Start the automation service
      return startAutomationService(session.user.email)
    } else if (action === "stop") {
      // Stop the automation service
      return stopAutomationService(session.user.email)
    } else if (action === "status") {
      // Get automation service status
      return getAutomationStatus(session.user.email)
    } else if (action === "process") {
      // Manually trigger processing
      return processNewEmails(session.user.email)
    }

    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400 }
    )

  } catch (error) {
    console.error("Automation service error:", error)
    return NextResponse.json(
      { error: "Automation service failed" },
      { status: 500 }
    )
  }
}

async function startAutomationService(userId: string) {
  try {
    await client.connect()
    const automationStatus = client.db("mails").collection("automation_status")

    await automationStatus.updateOne(
      { userId },
      { 
        $set: { 
          userId,
          enabled: true,
          lastCheck: new Date(),
          updatedAt: new Date()
        } 
      },
      { upsert: true }
    )

    return NextResponse.json({
      success: true,
      message: "Automation service started"
    })
  } finally {
    await client.close()
  }
}

async function stopAutomationService(userId: string) {
  try {
    await client.connect()
    const automationStatus = client.db("mails").collection("automation_status")

    await automationStatus.updateOne(
      { userId },
      { 
        $set: { 
          enabled: false,
          updatedAt: new Date()
        } 
      }
    )

    return NextResponse.json({
      success: true,
      message: "Automation service stopped"
    })
  } finally {
    await client.close()
  }
}

async function getAutomationStatus(userId: string) {
  try {
    await client.connect()
    const automationStatus = client.db("mails").collection("automation_status")

    const status = await automationStatus.findOne({ userId })

    return NextResponse.json({
      enabled: status?.enabled || false,
      lastCheck: status?.lastCheck,
      updatedAt: status?.updatedAt
    })
  } finally {
    await client.close()
  }
}

async function processNewEmails(userId: string) {
  let imapClient: Imap | null = null
  
  try {
    await client.connect()
    
    // Get user's SMTP config for IMAP connection
    const smtpConfigs = client.db("mails").collection("smtp_configs")
    const config = await smtpConfigs.findOne({ userId })
    
    if (!config) {
      return NextResponse.json(
        { error: "No SMTP configuration found" },
        { status: 404 }
      )
    }

    // Get automation templates
    const templates = client.db("mails").collection("automation_templates")
    const userTemplates = await templates.find({ 
      userId, 
      enabled: true 
    }).toArray() as AutomationTemplate[]

    if (userTemplates.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No active automation templates found"
      })
    }

    // Decrypt password
    const bytes = CryptoJS.AES.decrypt(config.password, ENCRYPTION_KEY)
    const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8)

    // Create IMAP connection
    imapClient = new Imap({
      user: config.username,
      password: decryptedPassword,
      host: config.host,
      port: config.port,
      tls: config.secure,
      tlsOptions: { rejectUnauthorized: false },
    })

    const newEmails = await fetchNewEmails(imapClient)
    
    if (newEmails.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No new emails found"
      })
    }

    // Process each new email against automation templates
    const automationResults = []
    
    for (const email of newEmails) {
      for (const template of userTemplates) {
        if (shouldAutoReply(email, template)) {
          const result = await sendAutomatedReply(email, template, config)
          automationResults.push({
            emailId: email.id,
            templateName: template.name,
            result
          })
          
          // Add delay if specified
          if (template.response.delay && template.response.delay > 0) {
            await new Promise(resolve => setTimeout(resolve, template.response.delay! * 1000))
          }
          
          break // Only send one automated reply per email
        }
      }
    }

    // Update last check time
    const automationStatus = client.db("mails").collection("automation_status")
    await automationStatus.updateOne(
      { userId },
      { $set: { lastCheck: new Date() } }
    )

    return NextResponse.json({
      success: true,
      message: `Processed ${newEmails.length} emails, sent ${automationResults.length} automated replies`,
      results: automationResults
    })

  } catch (error) {
    console.error("Process new emails error:", error)
    return NextResponse.json(
      { error: "Failed to process new emails" },
      { status: 500 }
    )
  } finally {
    if (imapClient) {
      imapClient.end()
    }
    await client.close()
  }
}

async function fetchNewEmails(imapClient: Imap): Promise<ProcessedEmail[]> {
  return new Promise((resolve, reject) => {
    const emails: ProcessedEmail[] = []

    imapClient.once('ready', () => {
      imapClient.openBox('INBOX', false, (err, box) => {
        if (err) {
          reject(err)
          return
        }

        // Search for emails from the last hour to get recent emails
        const oneHourAgo = new Date()
        oneHourAgo.setHours(oneHourAgo.getHours() - 1)
        
        imapClient.search([['SINCE', oneHourAgo]], (err, results) => {
          if (err) {
            reject(err)
            return
          }

          if (!results || results.length === 0) {
            resolve([])
            return
          }

          const fetch = imapClient.fetch(results.slice(-10), { // Get last 10 emails
            bodies: '',
            struct: true
          })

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
                }
              } catch (parseError) {
                console.error('Email parsing error:', parseError)
              }
            })
          })

          fetch.once('end', () => {
            resolve(emails)
          })

          fetch.once('error', (err) => {
            reject(err)
          })
        })
      })
    })

    imapClient.once('error', reject)
    imapClient.connect()
  })
}

function shouldAutoReply(email: ProcessedEmail, template: AutomationTemplate): boolean {
  const conditions = template.conditions
  
  // Check sender condition
  if (conditions.senderContains) {
    if (!email.from.toLowerCase().includes(conditions.senderContains.toLowerCase())) {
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

async function sendAutomatedReply(
  email: ProcessedEmail, 
  template: AutomationTemplate, 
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
      to: email.from,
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
    await client.connect()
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