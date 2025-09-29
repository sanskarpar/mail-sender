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
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const emailId = params.id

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

          const fetch = imap.fetch(emailId, {
            bodies: '',
            markSeen: false
          })

          let rawEmail = ''

          fetch.on('message', (msg, seqno) => {
            msg.on('body', (stream, info) => {
              stream.on('data', (chunk) => {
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