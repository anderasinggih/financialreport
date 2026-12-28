import { NextRequest, NextResponse } from "next/server"
import { clearDashboardSnapshot } from "@/lib/server/dashboardService"
import { callWorthfulTool } from "@/lib/server/worthfulMcp"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const args: Record<string, unknown> = {}

    const month = sp.get("month")?.trim()
    const fromDate = sp.get("from_date")?.trim()
    const toDate = sp.get("to_date")?.trim()
    const category = sp.get("category")?.trim()
    const wallet = sp.get("wallet")?.trim()
    const txType = sp.get("type")?.trim()
    const q = sp.get("q")?.trim()
    const includeExcluded = sp.get("include_excluded")
    const limitRaw = Number(sp.get("limit") || 100)

    if (month) args.month = month
    if (fromDate) args.from_date = fromDate
    if (toDate) args.to_date = toDate
    if (category) args.category = category
    if (wallet) args.card_name = wallet
    if (txType) args.type = txType
    if (q) args.query = q
    if (includeExcluded === "true" || includeExcluded === "1") {
      args.include_excluded = true
    }
    args.limit = Math.min(100, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 100))

    const res = await callWorthfulTool("list_transactions", args)
    return NextResponse.json(res)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list transactions" },
      { status: 502 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = (await req.json()) as Record<string, unknown>
    const result = await callWorthfulTool("add_transaction", payload)
    await clearDashboardSnapshot()
    return NextResponse.json(result)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add transaction" },
      { status: 502 }
    )
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const payload = (await req.json()) as Record<string, unknown>
    const result = await callWorthfulTool("update_transaction", payload)
    await clearDashboardSnapshot()
    return NextResponse.json(result)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update transaction" },
      { status: 502 }
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const payload = (await req.json()) as Record<string, unknown>
    if (!payload.confirm_token) {
      const preview = await callWorthfulTool<Record<string, unknown>>(
        "delete_transaction",
        payload
      )
      const token =
        (typeof preview.confirm_token === "string" && preview.confirm_token) ||
        (typeof preview.confirmToken === "string" && preview.confirmToken) ||
        null
      if (!token) {
        await clearDashboardSnapshot()
        return NextResponse.json(preview)
      }
      payload.confirm_token = token
    }

    const result = await callWorthfulTool("delete_transaction", payload)
    await clearDashboardSnapshot()
    return NextResponse.json(result)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete transaction" },
      { status: 502 }
    )
  }
}
