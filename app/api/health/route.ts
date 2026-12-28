import { NextResponse } from "next/server"
import { callWorthfulTool, getWorthfulEndpoint } from "@/lib/server/worthfulMcp"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const ctx = await callWorthfulTool<Record<string, unknown>>("get_account_context")
    return NextResponse.json({
      status: "ok",
      mode: "live_mcp_http",
      endpoint: getWorthfulEndpoint(),
      asOfDate: ctx.asOfDate ?? null,
      currentMonth: ctx.currentMonth ?? null,
      space: ctx.activeSpace ?? null,
      scope: ctx.scope ?? null,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Worthful MCP health check failed" },
      { status: 502 }
    )
  }
}
