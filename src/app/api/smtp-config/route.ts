import { NextRequest, NextResponse } from "next/server"
import { MongoClient } from "mongodb"
import CryptoJS from "crypto-js"
import { auth } from "../../../../auth"

const client = new MongoClient(process.env.MONGODB_URI!)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "your-secret-key"

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { host, port, username, password, secure } = body

    if (!host || !port || !username || !password) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      )
    }

    await client.connect()
    const smtpConfigs = client.db("mails").collection("smtp_configs")

    // Encrypt sensitive data
    const encryptedPassword = CryptoJS.AES.encrypt(password, ENCRYPTION_KEY).toString()

    // Save SMTP config
    await smtpConfigs.replaceOne(
      { userId: session.user.email },
      {
        userId: session.user.email,
        host,
        port: parseInt(port),
        username,
        password: encryptedPassword,
        secure: secure || false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      { upsert: true }
    )

    return NextResponse.json(
      { message: "SMTP configuration saved successfully" },
      { status: 200 }
    )
  } catch (error) {
    console.error("SMTP config error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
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

    await client.connect()
    const smtpConfigs = client.db("mails").collection("smtp_configs")

    const config = await smtpConfigs.findOne({ userId: session.user.email })

    if (!config) {
      return NextResponse.json(
        { error: "No SMTP configuration found" },
        { status: 404 }
      )
    }

    // Return config without password
    const { password, ...safeConfig } = config
    return NextResponse.json(safeConfig)
  } catch (error) {
    console.error("Get SMTP config error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}