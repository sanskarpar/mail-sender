import { NextRequest, NextResponse } from "next/server"
import { MongoClient } from "mongodb"
import CryptoJS from "crypto-js"
import Imap from "imap"
import { simpleParser } from "mailparser"
import { auth } from "../../../../../auth"

const client = new MongoClient(process.env.MONGODB_URI!)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "your-secret-key"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const resolvedParams = await params
    const emailId = resolvedParams.id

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

    // Fetch specific email from IMAP
    const emailData = await new Promise((resolve, reject) => {
      const imap = new Imap({
        user: config.username,
        password: decryptedPassword,
        host: config.host,
        port: config.port,
        tls: config.secure,
        tlsOptions: { rejectUnauthorized: false }
      })

      imap.once('ready', () => {
        imap.openBox('INBOX', true, (err, box) => {
          if (err) {
            reject(err)
            return
          }

          // emailId may be stored as `${user}-uid-<uid>` or `${user}-seq-<seqno>`
          let fetchObj: any
          const uidMatch = String(emailId).match(/-uid-(\d+)$/)
          const seqMatch = String(emailId).match(/-seq-(\d+)(?:-|$)/)

          if (uidMatch) {
            const uid = uidMatch[1]
            fetchObj = imap.fetch(uid, {
              bodies: '',
              markSeen: false
            })
          } else if (seqMatch) {
            const seq = seqMatch[1]
            fetchObj = imap.seq.fetch(seq, {
              bodies: '',
              markSeen: false
            })
          } else if (/^\d+$/.test(String(emailId))) {
            // plain numeric id treat as sequence number
            fetchObj = imap.seq.fetch(String(emailId), {
              bodies: '',
              markSeen: false
            })
          } else {
            // fallback: try fetching by sequence (may error if invalid)
            fetchObj = imap.fetch(emailId, {
              bodies: '',
              markSeen: false
            })
          }

          const fetch = fetchObj

          let rawEmail = ''

          fetch.on('message', (msg: any, seqno: number) => {
            msg.on('body', (stream: any, info: any) => {
              stream.on('data', (chunk: any) => {
                rawEmail += chunk.toString()
              })
            })

            msg.once('end', async () => {
              try {
                const parsed = await simpleParser(rawEmail)
                const toText = Array.isArray(parsed.to) ? 
                  parsed.to.map(addr => addr.text).join(', ') : 
                  parsed.to?.text || ''

                resolve({
                  subject: parsed.subject || 'No Subject',
                  from: parsed.from?.text || 'Unknown',
                  to: toText,
                  date: parsed.date || new Date(),
                  text: parsed.text || '',
                  html: parsed.html || '',
                  attachments: parsed.attachments?.map(att => ({
                    filename: att.filename,
                    size: att.size,
                    contentType: att.contentType
                  })) || []
                })
              } catch (parseError) {
                reject(parseError)
              }
            })
          })

          fetch.once('error', (err: any) => {
            reject(err)
          })

          fetch.once('end', () => {
            imap.end()
          })
        })
      })

      imap.once('error', (err: any) => {
        reject(err)
      })

      imap.connect()
    })

    return NextResponse.json({ email: emailData })

  } catch (error) {
    console.error("Fetch email error:", error)
    return NextResponse.json(
      { error: "Failed to fetch email" },
      { status: 500 }
    )
  }
}