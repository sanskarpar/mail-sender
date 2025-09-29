import { NextRequest, NextResponse } from "next/server"
import { MongoClient } from "mongodb"
import CryptoJS from "crypto-js"
import Imap from "imap"
import { simpleParser } from "mailparser"
import { auth } from "../../../../auth"

const client = new MongoClient(process.env.MONGODB_URI!)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "your-secret-key"

interface EmailData {
  id: string
  subject: string
  from: string
  date: Date
  body: string
  read: boolean
  seqno?: number
  uid?: number
  fullContent?: {
    text: string
    html: string
    attachments: number
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get("limit") || "10")
    const force = searchParams.get("force") === "true"

    await client.connect()
    const smtpConfigs = client.db("mails").collection("smtp_configs")
    const emails = client.db("mails").collection("emails")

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

    // Check cache
    const cachedEmails = await emails
      .find({ userId: session.user.email })
      .sort({ date: -1 })
      .limit(limit)
      .toArray()

    const oneMinuteAgo = new Date(Date.now() - 1 * 60 * 1000)
    const hasRecentCache = !force && cachedEmails.length >= Math.min(limit, 10) && 
      cachedEmails.some(email => email.fetchedAt && email.fetchedAt > oneMinuteAgo)

    if (hasRecentCache) {
      console.log(`Using cached emails: ${cachedEmails.length} emails`)
      return NextResponse.json({ emails: cachedEmails.slice(0, limit), fromCache: true })
    }

    // Fetch emails from IMAP
    const fetchedEmails = await Promise.race([
      new Promise<EmailData[]>((resolve, reject) => {
        const imap = new Imap({
          user: config.username,
          password: decryptedPassword,
          host: config.host,
          port: config.port,
          tls: config.secure,
          tlsOptions: { rejectUnauthorized: false },
          connTimeout: 30000,
          authTimeout: 15000,
          keepalive: false
        })

        const emailList: EmailData[] = []
        let resolved = false // Flag to prevent double resolution

        imap.once('ready', () => {
          imap.openBox('INBOX', true, (err, box) => {
            if (err) {
              reject(err)
              return
            }

            console.log(`Total emails in mailbox: ${box.messages.total}`)
            
            if (box.messages.total === 0) {
              resolve([])
              return
            }

            // Get the range of most recent emails by sequence number
            // Sequence numbers are 1-based and the highest number is the most recent
            const totalEmails = box.messages.total
            const emailsToFetch = Math.min(totalEmails, limit)
            const startSeq = Math.max(1, totalEmails - emailsToFetch + 1)
            const endSeq = totalEmails
            
            console.log(`Fetching emails from sequence ${startSeq} to ${endSeq} (${emailsToFetch} emails)`)

            // Fetch by sequence range instead of search results
            const fetch = imap.seq.fetch(`${startSeq}:${endSeq}`, {
              bodies: '',
              markSeen: false,
              struct: true
            })

            let processedCount = 0
            const totalToProcess = emailsToFetch

            fetch.on('message', (msg, seqno) => {
              let rawEmail = ''

              msg.on('body', (stream, info) => {
                stream.on('data', (chunk) => {
                  rawEmail += chunk.toString()
                })
              })

              msg.once('attributes', (attrs) => {
                const isRead = attrs.flags.includes('\\Seen')
                const uid = attrs.uid
                
                msg.once('end', async () => {
                  try {
                    const parsed = await simpleParser(rawEmail)
                    
                    // Extract text content
                    let bodyText = ''
                    if (parsed.text) {
                      bodyText = parsed.text.substring(0, 500) + (parsed.text.length > 500 ? '...' : '')
                    } else if (parsed.html) {
                      bodyText = parsed.html.replace(/<[^>]*>/g, '').substring(0, 500)
                      if (parsed.html.length > 500) bodyText += '...'
                    } else {
                      bodyText = 'No preview available'
                    }

                    bodyText = bodyText.replace(/\s+/g, ' ').trim()

                    // Use UID for more reliable unique identification
                    const messageId = uid ? `${session.user!.email}-uid-${uid}` : 
                      (parsed.messageId ? 
                        parsed.messageId.replace(/[<>]/g, '') : 
                        `${session.user!.email}-seq-${seqno}-${Date.now()}`)
                    
                    emailList.push({
                      id: messageId,
                      subject: parsed.subject || 'No Subject',
                      from: parsed.from?.text || 'Unknown',
                      date: parsed.date || new Date(),
                      body: bodyText,
                      read: isRead,
                      seqno: seqno,
                      uid: uid,
                      fullContent: {
                        text: parsed.text || '',
                        html: parsed.html || '',
                        attachments: parsed.attachments?.length || 0
                      }
                    })
                    
                    processedCount++
                    console.log(`Processed email ${processedCount}/${totalToProcess}: ${parsed.subject}`)
                    
                    if (processedCount === totalToProcess && !resolved) {
                      resolved = true
                      // Sort by sequence number (descending) to get most recent first
                      // Higher sequence numbers = more recent emails
                      emailList.sort((a, b) => {
                        if (a.seqno && b.seqno) {
                          return b.seqno - a.seqno
                        }
                        // Fallback to date sorting
                        return new Date(b.date).getTime() - new Date(a.date).getTime()
                      })
                      
                      // Remove duplicates based on UID or message ID (more reliable than subject/from)
                      const uniqueEmails = emailList.filter((email, index, self) => 
                        index === self.findIndex(e => e.id === email.id)
                      )
                      
                      console.log(`Returning ${uniqueEmails.length} unique emails`)
                      imap.end()
                      resolve(uniqueEmails)
                    }
                  } catch (parseError) {
                    console.error('Email parsing error:', parseError)
                    
                    emailList.push({
                      id: `fallback-${uid || seqno}-${Date.now()}`,
                      subject: 'Email parsing failed',
                      from: 'Unknown',
                      date: new Date(),
                      body: 'Unable to parse email content',
                      read: isRead,
                      seqno: seqno,
                      uid: uid
                    })
                    
                    processedCount++
                    if (processedCount === totalToProcess && !resolved) {
                      resolved = true
                      const uniqueEmails = emailList.filter((email, index, self) => 
                        index === self.findIndex(e => e.id === email.id)
                      )
                      uniqueEmails.sort((a, b) => {
                        if (a.seqno && b.seqno) {
                          return b.seqno - a.seqno
                        }
                        return new Date(b.date).getTime() - new Date(a.date).getTime()
                      })
                      imap.end()
                      resolve(uniqueEmails)
                    }
                  }
                })
              })
            })

            fetch.once('error', (err) => {
              console.error('IMAP fetch error:', err)
              reject(err)
            })

            fetch.once('end', () => {
              console.log('IMAP fetch ended')
              // Add a delay to ensure all async email processing is complete
              setTimeout(() => {
                if (processedCount < totalToProcess && processedCount > 0 && !resolved) {
                  resolved = true
                  console.log(`Fetch ended but only processed ${processedCount}/${totalToProcess}, returning what we have`)
                  const uniqueEmails = emailList.filter((email, index, self) => 
                    index === self.findIndex(e => e.id === email.id)
                  )
                  uniqueEmails.sort((a, b) => {
                    if (a.seqno && b.seqno) {
                      return b.seqno - a.seqno
                    }
                    return new Date(b.date).getTime() - new Date(a.date).getTime()
                  })
                  console.log(`Returning ${uniqueEmails.length} emails from fetch end handler`)
                  imap.end()
                  resolve(uniqueEmails)
                } else if (processedCount === 0 && !resolved) {
                  resolved = true
                  console.log('No emails processed, returning empty array')
                  imap.end()
                  resolve([])
                }
              }, 2000) // Wait 2 seconds for any remaining async processing
            })
          })
        })

        imap.once('error', (err: any) => {
          console.error('IMAP connection error:', err)
          reject(err)
        })

        imap.connect()
      }),
      
      // Timeout after 2 minutes
      new Promise<EmailData[]>((_, reject) => {
        setTimeout(() => {
          reject(new Error('Email fetch timeout after 2 minutes'))
        }, 2 * 60 * 1000)
      })
    ])

    console.log(`Successfully fetched ${fetchedEmails.length} emails`)

    // Clear old cache and insert new emails
    await emails.deleteMany({ userId: session.user.email })

    if (fetchedEmails.length > 0) {
      const emailsWithUserId = fetchedEmails.map(email => ({
        ...email,
        userId: session.user!.email,
        fetchedAt: new Date()
      }))

      await emails.insertMany(emailsWithUserId)
    }

    return NextResponse.json({ emails: fetchedEmails, fromCache: false })

  } catch (error) {
    console.error("Fetch emails error:", error)
    return NextResponse.json(
      { error: "Failed to fetch emails", details: error instanceof Error ? error.message : String(error) },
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