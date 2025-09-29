import { NextRequest, NextResponse } from "next/server"
import { MongoClient, ObjectId } from "mongodb"
import { auth } from "../../../../auth"

const client = new MongoClient(process.env.MONGODB_URI!)

interface AutomationTemplate {
  _id?: ObjectId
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
    delay?: number // Delay in seconds before sending reply
  }
  createdAt: Date
  updatedAt: Date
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
    const templates = client.db("mails").collection("automation_templates")

    const userTemplates = await templates
      .find({ userId: session.user.email })
      .sort({ createdAt: -1 })
      .toArray()

    return NextResponse.json({ templates: userTemplates })

  } catch (error) {
    console.error("Get automation templates error:", error)
    return NextResponse.json(
      { error: "Failed to fetch automation templates" },
      { status: 500 }
    )
  } finally {
    await client.close()
  }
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

    const body = await request.json()
    
    if (!body.name || !body.response?.subject) {
      return NextResponse.json(
        { error: "Missing required fields: name, response.subject" },
        { status: 400 }
      )
    }

    const template: AutomationTemplate = {
      userId: session.user.email,
      name: body.name,
      enabled: body.enabled ?? true,
      conditions: body.conditions || {},
      response: {
        subject: body.response.subject,
        text: body.response.text,
        html: body.response.html,
        delay: body.response.delay || 0
      },
      createdAt: new Date(),
      updatedAt: new Date()
    }

    await client.connect()
    const templates = client.db("mails").collection("automation_templates")

    const result = await templates.insertOne(template)

    return NextResponse.json({
      success: true,
      templateId: result.insertedId,
      message: "Automation template created successfully"
    })

  } catch (error) {
    console.error("Create automation template error:", error)
    return NextResponse.json(
      { error: "Failed to create automation template" },
      { status: 500 }
    )
  } finally {
    await client.close()
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { templateId, ...updateData } = body

    if (!templateId) {
      return NextResponse.json(
        { error: "Missing templateId" },
        { status: 400 }
      )
    }

    await client.connect()
    const templates = client.db("mails").collection("automation_templates")

    const result = await templates.updateOne(
      { _id: new ObjectId(templateId), userId: session.user.email },
      { 
        $set: { 
          ...updateData, 
          updatedAt: new Date() 
        } 
      }
    )

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { error: "Template not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      message: "Automation template updated successfully"
    })

  } catch (error) {
    console.error("Update automation template error:", error)
    return NextResponse.json(
      { error: "Failed to update automation template" },
      { status: 500 }
    )
  } finally {
    await client.close()
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const templateId = searchParams.get("id")

    if (!templateId) {
      return NextResponse.json(
        { error: "Missing template ID" },
        { status: 400 }
      )
    }

    await client.connect()
    const templates = client.db("mails").collection("automation_templates")

    const result = await templates.deleteOne({
      _id: new ObjectId(templateId),
      userId: session.user.email
    })

    if (result.deletedCount === 0) {
      return NextResponse.json(
        { error: "Template not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      message: "Automation template deleted successfully"
    })

  } catch (error) {
    console.error("Delete automation template error:", error)
    return NextResponse.json(
      { error: "Failed to delete automation template" },
      { status: 500 }
    )
  } finally {
    await client.close()
  }
}