import { NextRequest, NextResponse } from "next/server"
import { MongoClient } from "mongodb"
import CryptoJS from "crypto-js"
import Imap from "imap"
import { simpleParser } from "mailparser"
import { auth } from "../../../../auth"

const client = new MongoClient(process.env.MONGODB_URI!)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "your-secret-key"
const CACHE_TTL_MS = parseInt(process.env.EMAIL_CACHE_TTL_MS || "300000", 10) // 5 minutes
let mongoConnected = false
let emailsIndexEnsured = false

async function ensureMongoConnected() {
  if (!mongoConnected) {
    await client.connect()
    mongoConnected = true
  }

  if (!emailsIndexEnsured) {
    await client
      .db("mails")
      .collection("emails")
      .createIndex({ userId: 1, date: -1 })
    emailsIndexEnsured = true
  }
}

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
    const offset = parseInt(searchParams.get("offset") || "0")
    const force = searchParams.get("force") === "true"

    await ensureMongoConnected()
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

    // Check cache first so we can avoid IMAP work on common page loads.
    const [totalCachedCount, cachedEmails] = await Promise.all([
      emails.countDocuments({ userId: session.user.email }),
      emails
        .find({ userId: session.user.email })
        .sort({ date: -1 })
        .skip(offset)
        .limit(limit)
        .toArray()
    ])

    const ttlThreshold = new Date(Date.now() - CACHE_TTL_MS)
    const hasFreshCache = cachedEmails.some(email => email.fetchedAt && email.fetchedAt > ttlThreshold)
    const hasCompleteCachedPage = cachedEmails.length === limit || offset + cachedEmails.length >= totalCachedCount
    const canServeCache = !force && cachedEmails.length > 0 && (hasFreshCache || hasCompleteCachedPage)

    if (canServeCache) {
      console.log(`Using cached emails: ${cachedEmails.length} emails`)
      const hasMore = totalCachedCount > offset + cachedEmails.length || cachedEmails.length === limit
      return NextResponse.json({
        emails: cachedEmails.slice(0, limit),
        fromCache: true,
        total: totalCachedCount,
        hasMore,
        stale: !hasFreshCache,
      })
    }

    // Fetch emails from IMAP
    let mailboxTotal = 0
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
            mailboxTotal = totalEmails

            if (offset >= totalEmails) {
              resolve([])
              return
            }

            const endSeq = totalEmails - offset
            const availableFromOffset = totalEmails - offset
            const emailsToFetch = Math.min(limit, availableFromOffset)
            const startSeq = Math.max(1, endSeq - emailsToFetch + 1)
            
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
                    const parsed = await simpleParser(rawEmail, {
                      skipTextToHtml: true,
                      skipHtmlToText: true,
                      skipImageLinks: true,
                    })
                    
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
              }, 250) // Small buffer for remaining async message parsing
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

    // Upsert only fetched page to keep existing cache pages intact.
    if (fetchedEmails.length > 0) {
      const fetchedAt = new Date()
      await emails.bulkWrite(
        fetchedEmails.map(email => ({
          updateOne: {
            filter: { userId: session.user!.email, id: email.id },
            update: {
              $set: {
                ...email,
                userId: session.user!.email,
                fetchedAt
              }
            },
            upsert: true
          }
        }))
      )
    }

    const hasMore = mailboxTotal > offset + fetchedEmails.length
    return NextResponse.json({ emails: fetchedEmails, fromCache: false, total: mailboxTotal, hasMore })

  } catch (error) {
    console.error("Fetch emails error:", error)
    return NextResponse.json(
      { error: "Failed to fetch emails", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}