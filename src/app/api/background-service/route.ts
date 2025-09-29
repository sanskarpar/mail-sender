import { NextRequest, NextResponse } from "next/server"
import { auth } from "../../../../auth"
import automationService from "../../../lib/automation-service"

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

    switch (action) {
      case "start-service":
        await automationService.start()
        return NextResponse.json({
          success: true,
          message: "Background automation service started"
        })
        
      case "stop-service":
        automationService.stop()
        return NextResponse.json({
          success: true,
          message: "Background automation service stopped"
        })
        
      case "service-status":
        return NextResponse.json({
          isRunning: automationService.isRunning(),
          message: automationService.isRunning() ? "Service is running" : "Service is stopped"
        })
        
      default:
        return NextResponse.json(
          { error: "Invalid action" },
          { status: 400 }
        )
    }

  } catch (error) {
    console.error("Background service error:", error)
    return NextResponse.json(
      { error: "Background service operation failed" },
      { status: 500 }
    )
  }
}