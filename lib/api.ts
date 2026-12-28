export interface CategoryItem {
  category: string
  categoryLabel: string
  amount: number
  count: number
  sharePercent: number
}

export interface CategoryTopTx {
  id: string
  date: string
  amount: number
  description: string
  category: string
  categoryLabel?: string
  cardName?: string | null
}

export interface MonthlyBreakdown {
  month: string
  total: number
  incomeTotal?: number
  netSavings?: number
  totalTransactions?: number
  transactionCount: number
  previousMonth?: string
  previousTotal?: number
  changeAmount?: number
  changePercent?: number | null
  period?: { startDate?: string; endDate?: string }
  excludedSummary?: { excludedTotal?: number; excludedTransactionCount?: number }
  categories: CategoryItem[]
}

export interface WalletItem {
  id: string
  name: string
  type: string
  balance: number
  transactionCount: number
}

export interface MatchedSummary {
  countedExpenseTotal: number
  countedIncomeTotal: number
  excludedExpenseTotal: number
  excludedIncomeTotal: number
  netCounted: number
}

export interface BudgetItemRaw {
  category?: string
  categoryLabel?: string
  label?: string
  amount?: number
  limit?: number
  budgetAmount?: number
  spent?: number
  spentAmount?: number
  remaining?: number
  percentUsed?: number
  overBudget?: boolean
  paceStatus?: string
}

export interface DashboardResponse {
  source: string
  endpoint: string
  fetchedAtMs?: number
  cachedSnapshot?: boolean
  activeMonth: string
  activeYear: string
  context: {
    asOfDate?: string
    activeSpace?: { name?: string }
    categories?: {
      expense?: { key: string; label: string }[]
      income?: { key: string; label: string }[]
    }
    walletsAndCards?: { id: string; name: string; type: string }[]
  }
  summary: {
    asOfDate?: string
    month?: string
    currency?: string
    netWorth: number
    totalAssets: number
    totalLiabilities: number
    monthlyIncome: number
    monthlySpending: number
    excludedMonthlySpending: number
    netCashflow: number
    savingRatePercent?: number | null
  }
  wallets: {
    summary?: { totalLiquidCash: number }
    wallets: WalletItem[]
  }
  budgets?: {
    month?: string
    overall?: BudgetItemRaw | null
    categories?: BudgetItemRaw[]
    period?: {
      daysElapsed?: number
      daysLeft?: number
      totalDays?: number
      percentElapsed?: number
    }
  }
  selectedBreakdown: MonthlyBreakdown
  selectedMonthSummary: {
    month: string
    totalMatched: number
    matchedSummary: MatchedSummary
    transactions?: TransactionItem[]
  }
  annualSummary: {
    year: string
    totalMatched: number
    matchedSummary: MatchedSummary
  }
  annualTopByCategory?: Record<string, CategoryTopTx[]>
  monthlyBreakdowns: MonthlyBreakdown[]
}

export interface TransactionItem {
  id: string
  date: string
  type: "expense" | "income"
  amount: number
  category: string
  categoryLabel?: string
  subcategory?: string | null
  description?: string
  cardName?: string | null
  excludedFromReports?: boolean
}

export interface TransactionsResponse {
  totalMatched: number
  returned: number
  truncated: boolean
  matchedSummary: MatchedSummary
  transactions: TransactionItem[]
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const attempt = async () => {
    const res = await fetch(url, options)
    const raw = await res.text()
    let data: Record<string, unknown> | null = null
    try {
      data = raw ? (JSON.parse(raw) as Record<string, unknown>) : null
    } catch {
      data = null
    }
    if (!res.ok) {
      const msg =
        (data && typeof data.error === "string" && data.error) ||
        (raw && raw.length < 160 ? raw : `Server error (HTTP ${res.status})`)
      const err = new Error(msg) as Error & { status?: number }
      err.status = res.status
      throw err
    }
    if (!data) {
      throw new Error("Server returned an empty or invalid response")
    }
    return data as T
  }

  try {
    return await attempt()
  } catch (err) {
    const status = (err as { status?: number })?.status
    if (!options?.method || options.method === "GET") {
      if (!status || status >= 500) {
        await new Promise((r) => setTimeout(r, 400))
        return attempt()
      }
    }
    throw err
  }
}

export function getDashboard(month?: string, forceFresh = false) {
  const params = new URLSearchParams()
  if (month) params.set("month", month)
  if (forceFresh) params.set("refresh", "true")
  const q = params.toString() ? `?${params.toString()}` : ""
  return requestJson<DashboardResponse>(`/api/dashboard${q}`)
}

export function getTransactions(params: URLSearchParams) {
  return requestJson<TransactionsResponse>(`/api/transactions?${params.toString()}`)
}

export function addTransaction(payload: {
  type: string
  date: string
  amount: number
  wallet_or_card: string
  category: string
  description: string
}) {
  return requestJson("/api/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
}

export function updateTransaction(payload: {
  id: string
  date?: string
  amount?: number
  category?: string
  description?: string
  exclude_from_reports?: boolean
}) {
  return requestJson("/api/transactions", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
}

export function deleteTransaction(id: string) {
  return requestJson("/api/transactions", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  })
}
