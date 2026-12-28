import { NextRequest, NextResponse } from "next/server"
import { getDashboardSnapshotOrLive } from "@/lib/server/dashboardService"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const month = req.nextUrl.searchParams.get("month") || undefined
    const refreshParam = req.nextUrl.searchParams.get("refresh")
    const forceRefresh = refreshParam === "true" || refreshParam === "1"

    const data = await getDashboardSnapshotOrLive(month, forceRefresh)
    return NextResponse.json(data)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard data" },
      { status: 502 }
    )
  }
}
