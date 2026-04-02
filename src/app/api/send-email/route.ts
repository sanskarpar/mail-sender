import { NextRequest, NextResponse } from "next/server"
import { MongoClient } from "mongodb"
import CryptoJS from "crypto-js"
import nodemailer from "nodemailer"
import { auth } from "../../../../auth"

const client = new MongoClient(process.env.MONGODB_URI!)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "your-secret-key"

//daoihdahodha

interface SendEmailRequest {
  to: string
  subject: string
  text?: string
  html?: string
  inReplyTo?: string
  references?: string
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const body: SendEmailRequest = await request.json()
    
    if (!body.to || !body.subject) {
      return NextResponse.json(
        { error: "Missing required fields: to, subject" },
        { status: 400 }
      )
    }

    await client.connect()
    const smtpConfigs = client.db("mails").collection("smtp_configs")

    // Get user's SMTP config
    const config = await smtpConfigs.findOne({ userId: session.user.email })
    if (!config) {
      return NextResponse.json(
        { error: "No SMTP configuration found" },
        { status: 404 }
      )
    }

    // Decrypt password
    const bytes = CryptoJS.AES.decrypt(config.password, ENCRYPTION_KEY)
    const decryptedPassword = bytes.toString(CryptoJS.enc.Utf8)

    // Create SMTP transporter
    // Convert IMAP settings to SMTP settings
    let smtpPort = 587 // Default SMTP port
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
      // For other providers, try to convert imap. to smtp.
      smtpHost = config.host.replace('imap.', 'smtp.')
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465, // true for 465, false for other ports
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
      to: body.to,
      subject: body.subject,
    }

    // Add text or HTML content
    if (body.html) {
      mailOptions.html = body.html
      if (body.text) {
        mailOptions.text = body.text
      }
    } else if (body.text) {
      mailOptions.text = body.text
    }

    // Add reply headers if this is a reply
    if (body.inReplyTo) {
      mailOptions.inReplyTo = body.inReplyTo
    }
    if (body.references) {
      mailOptions.references = body.references
    }

    // Send email
    const info = await transporter.sendMail(mailOptions)

    console.log('Email sent:', info.messageId)

    // Store sent email in database for reference
    const sentEmails = client.db("mails").collection("sent_emails")
    await sentEmails.insertOne({
      userId: session.user.email,
      to: body.to,
      subject: body.subject,
      text: body.text,
      html: body.html,
      inReplyTo: body.inReplyTo,
      references: body.references,
      messageId: info.messageId,
      sentAt: new Date()
    })

    return NextResponse.json({ 
      success: true, 
      messageId: info.messageId,
      message: "Email sent successfully"
    })

  } catch (error) {
    console.error("Send email error:", error)
    return NextResponse.json(
      { 
        error: "Failed to send email", 
        details: error instanceof Error ? error.message : String(error) 
      },
      { status: 500 }
    )
  } finally {
    try {
      await client.close()
    } catch (error) {
      console.error("MongoDB connection close error:", error)
    }
  }
}