import fs from "node:fs/promises"
import path from "node:path"
import { callWorthfulTool, getWorthfulEndpoint } from "@/lib/server/worthfulMcp"

interface SnapshotFile {
  defaultMonth: string | null
  months: Record<string, Record<string, unknown>>
}

const SNAPSHOT_TTL_MS = 60_000
const SNAPSHOT_PATH = path.join(process.cwd(), "data", "snapshot.json")

const g = globalThis as typeof globalThis & {
  __worthfulSnapshot?: SnapshotFile
  __worthfulSnapshotLoaded?: boolean
  __worthfulSyncTimerStarted?: boolean
  __worthfulInflight?: Map<string, Promise<Record<string, unknown>>>
}

function getStore(): SnapshotFile {
  if (!g.__worthfulSnapshot) {
    g.__worthfulSnapshot = { defaultMonth: null, months: {} }
  }
  if (!g.__worthfulInflight) {
    g.__worthfulInflight = new Map()
  }
  return g.__worthfulSnapshot
}

async function ensureDiskLoaded(): Promise<SnapshotFile> {
  const store = getStore()
  if (g.__worthfulSnapshotLoaded) return store
  g.__worthfulSnapshotLoaded = true
  try {
    const raw = await fs.readFile(SNAPSHOT_PATH, "utf-8")
    const parsed = JSON.parse(raw) as Partial<SnapshotFile>
    if (parsed && typeof parsed === "object") {
      if (parsed.defaultMonth) store.defaultMonth = parsed.defaultMonth
      if (parsed.months && typeof parsed.months === "object") {
        Object.assign(store.months, parsed.months)
      }
    }
  } catch {
    // Also seed from legacy Rust snapshot if present once
    try {
      const legacy = await fs.readFile(
        path.join(process.cwd(), "..", "data", "snapshot.json"),
        "utf-8"
      )
      const parsed = JSON.parse(legacy) as Partial<SnapshotFile>
      if (parsed?.months) {
        if (parsed.defaultMonth) store.defaultMonth = parsed.defaultMonth
        Object.assign(store.months, parsed.months)
      }
    } catch {
      // No disk snapshot yet
    }
  }
  return store
}

async function persistSnapshot(store: SnapshotFile): Promise<void> {
  try {
    await fs.mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true })
    await fs.writeFile(SNAPSHOT_PATH, JSON.stringify(store, null, 2), "utf-8")
  } catch {
    // Ignore on read-only serverless filesystems
  }
}

async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let nextIdx = 0
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx++
      results[idx] = await worker(items[idx])
    }
  })
  await Promise.all(runners)
  return results
}

export async function fetchLiveDashboard(
  targetMonth?: string
): Promise<{ activeMonth: string; payload: Record<string, unknown> }> {
  const [context, summary, wallets, bills, recurring, portfolio] = await Promise.all([
    callWorthfulTool<Record<string, unknown>>("get_account_context"),
    callWorthfulTool<Record<string, unknown>>("get_financial_summary"),
    callWorthfulTool<Record<string, unknown>>("list_cards_and_limits"),
    callWorthfulTool<Record<string, unknown>>("list_bills_and_loans"),
    callWorthfulTool<Record<string, unknown>>("list_recurring"),
    callWorthfulTool<Record<string, unknown>>("list_portfolio"),
  ])

  const activeMonth =
    targetMonth ||
    (typeof summary.month === "string" && summary.month ? summary.month : "2026-12")
  const yearPrefix = activeMonth.slice(0, 4) || "2026"

  const [budgets, selectedMonthTx, annualTx] = await Promise.all([
    callWorthfulTool<Record<string, unknown>>("list_budgets", { month: activeMonth }),
    callWorthfulTool<Record<string, unknown>>("list_transactions", {
      month: activeMonth,
      limit: 100,
    }),
    callWorthfulTool<Record<string, unknown>>("list_transactions", {
      from_date: `${yearPrefix}-01-01`,
      to_date: `${yearPrefix}-12-31`,
      limit: 1,
    }),
  ])

  const monthNumbers = Array.from({ length: 12 }, (_, i) =>
    `${yearPrefix}-${String(i + 1).padStart(2, "0")}`
  )

  const annualCatMap = new Map<
    string,
    {
      id: string
      date: string
      amount: number
      description: string
      category: string
      categoryLabel?: string
      cardName?: string | null
    }[]
  >()

  const monthlyBreakdowns = await mapConcurrent(monthNumbers, 6, async (monthStr) => {
    const [bd, txSummary] = await Promise.all([
      callWorthfulTool<Record<string, unknown>>("get_spending_breakdown", {
        month: monthStr,
      }),
      callWorthfulTool<Record<string, unknown>>("list_transactions", {
        month: monthStr,
        limit: 100,
      }),
    ])
    const txs = Array.isArray(txSummary.transactions)
      ? (txSummary.transactions as Record<string, unknown>[])
      : []
    for (const raw of txs) {
      if (raw.type !== "expense" || raw.excludedFromReports) continue
      const cat = String(raw.category || "")
      if (!cat) continue
      const list = annualCatMap.get(cat) || []
      list.push({
        id: String(raw.id || ""),
        date: String(raw.date || ""),
        amount: Number(raw.amount || 0),
        description: String(raw.description || ""),
        category: cat,
        categoryLabel:
          typeof raw.categoryLabel === "string" ? raw.categoryLabel : undefined,
        cardName:
          typeof raw.cardName === "string" || raw.cardName === null
            ? raw.cardName
            : null,
      })
      annualCatMap.set(cat, list)
    }
    const ms = (txSummary.matchedSummary || {}) as Record<string, unknown>
    return {
      ...bd,
      incomeTotal: ms.countedIncomeTotal ?? 0,
      netSavings: ms.netCounted ?? 0,
      totalTransactions: txSummary.totalMatched ?? 0,
    }
  })

  const annualTopByCategory: Record<string, unknown[]> = {}
  for (const [cat, list] of annualCatMap.entries()) {
    annualTopByCategory[cat] = [...list]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
  }

  monthlyBreakdowns.sort((a, b) =>
    String((a as { month?: string }).month || "").localeCompare(
      String((b as { month?: string }).month || "")
    )
  )

  const selectedBreakdown =
    monthlyBreakdowns.find(
      (m) => (m as { month?: string }).month === activeMonth
    ) || {}

  const payload: Record<string, unknown> = {
    source: "live_mcp_http",
    endpoint: getWorthfulEndpoint(),
    fetchedAtMs: Date.now(),
    cachedSnapshot: false,
    activeMonth,
    activeYear: yearPrefix,
    context,
    summary,
    wallets,
    budgets,
    bills,
    recurring,
    portfolio,
    selectedBreakdown,
    selectedMonthSummary: {
      month: activeMonth,
      totalMatched: selectedMonthTx.totalMatched ?? 0,
      matchedSummary: selectedMonthTx.matchedSummary ?? {},
      transactions: selectedMonthTx.transactions ?? [],
    },
    annualSummary: {
      year: yearPrefix,
      totalMatched: annualTx.totalMatched ?? 0,
      matchedSummary: annualTx.matchedSummary ?? {},
    },
    annualTopByCategory,
    monthlyBreakdowns,
  }

  return { activeMonth, payload }
}

function startBackgroundSyncOnce() {
  if (g.__worthfulSyncTimerStarted) return
  g.__worthfulSyncTimerStarted = true
  const timer = setInterval(async () => {
    try {
      const store = await ensureDiskLoaded()
      const { activeMonth, payload } = await fetchLiveDashboard(undefined)
      store.defaultMonth = activeMonth
      store.months[activeMonth] = payload
      await persistSnapshot(store)
    } catch {
      // Retain previous snapshot on transient upstream hiccup
    }
  }, SNAPSHOT_TTL_MS)
  if (typeof timer.unref === "function") timer.unref()
}

export async function getDashboardSnapshotOrLive(
  targetMonth?: string,
  forceRefresh = false
): Promise<Record<string, unknown>> {
  startBackgroundSyncOnce()
  const store = await ensureDiskLoaded()
  const cleanMonth = targetMonth?.trim() || undefined
  const key = cleanMonth || store.defaultMonth || "__DEFAULT__"

  const existing =
    cleanMonth
      ? store.months[cleanMonth]
      : store.defaultMonth
      ? store.months[store.defaultMonth]
      : undefined

  if (!forceRefresh && existing && existing.annualTopByCategory) {
    const fetchedAt = Number(existing.fetchedAtMs || 0)
    const isStale = Date.now() - fetchedAt > SNAPSHOT_TTL_MS
    if (isStale && !g.__worthfulInflight!.has(key)) {
      // Trigger silent background refresh while returning snapshot instantaneously
      const bg = fetchLiveDashboard(cleanMonth)
        .then(async ({ activeMonth, payload }) => {
          if (!cleanMonth) store.defaultMonth = activeMonth
          store.months[activeMonth] = payload
          await persistSnapshot(store)
          return payload
        })
        .catch(() => existing)
        .finally(() => {
          g.__worthfulInflight?.delete(key)
        })
      g.__worthfulInflight!.set(key, bg)
    }
    return { ...existing, cachedSnapshot: true }
  }

  const inflight = g.__worthfulInflight!.get(key)
  if (inflight) {
    return inflight
  }

  const job = (async () => {
    try {
      const { activeMonth, payload } = await fetchLiveDashboard(cleanMonth)
      if (!cleanMonth) store.defaultMonth = activeMonth
      store.months[activeMonth] = payload
      await persistSnapshot(store)
      return payload
    } catch (err) {
      if (existing) {
        return { ...existing, cachedSnapshot: true }
      }
      throw err
    } finally {
      g.__worthfulInflight?.delete(key)
    }
  })()

  g.__worthfulInflight!.set(key, job)
  return job
}

export async function clearDashboardSnapshot(): Promise<void> {
  const store = await ensureDiskLoaded()
  store.defaultMonth = null
  store.months = {}
  await persistSnapshot(store)
}
