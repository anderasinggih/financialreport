import type { DashboardResponse } from "./api"
import { fmtIDR, formatMonthName } from "./format"

export interface ReportNote {
  title: string
  text: string
}

export function buildExecutiveNotes(data: DashboardResponse): ReportNote[] {
  const summary = data.summary
  const breakdown = data.selectedBreakdown
  const monthStats = data.selectedMonthSummary.matchedSummary
  const annual = data.annualSummary.matchedSummary
  const topCat = breakdown.categories?.[0]

  const income = Number(monthStats.countedIncomeTotal ?? summary.monthlyIncome ?? 0)
  const expense = Number(monthStats.countedExpenseTotal ?? breakdown.total ?? 0)
  const net = income - expense
  const pctSaved = income > 0 ? Math.round((net / income) * 100) : null

  const notes: ReportNote[] = [
    {
      title: "Total Cash & Net Worth",
      text: `Across all accounts and cash, our current net worth is ${fmtIDR(summary.netWorth)}.`,
    },
    {
      title: `${formatMonthName(data.activeMonth)} Result`,
      text:
        net >= 0
          ? `Money in ${fmtIDR(income)}, spent ${fmtIDR(expense)}, leaving ${fmtIDR(net)} saved${pctSaved != null ? ` (${pctSaved}%)` : ""}.`
          : `Spending (${fmtIDR(expense)}) exceeded income (${fmtIDR(income)}) by ${fmtIDR(Math.abs(net))}.`,
    },
  ]

  if (topCat) {
    notes.push({
      title: "Biggest Spend This Month",
      text: `Most money went to ${topCat.categoryLabel} at ${fmtIDR(topCat.amount)} (${topCat.sharePercent}% of monthly spending).`,
    })
  }

  notes.push({
    title: `${data.activeYear} Total So Far`,
    text: `Total income ${fmtIDR(annual.countedIncomeTotal)} and total living expenses ${fmtIDR(annual.countedExpenseTotal)}.`,
  })

  return notes
}

export function buildMonthlyEvaluation(data: DashboardResponse) {
  const breakdown = data.selectedBreakdown
  const monthStats = data.selectedMonthSummary.matchedSummary
  const categories = breakdown.categories || []

  const income = Number(monthStats.countedIncomeTotal || 0)
  const spending = Number(breakdown.total ?? monthStats.countedExpenseTotal ?? 0)
  const excluded = Number(
    monthStats.excludedExpenseTotal ?? breakdown.excludedSummary?.excludedTotal ?? 0
  )
  const net = income - spending

  const isCurrent = data.summary.month === data.activeMonth
  const days = isCurrent
    ? Math.max(1, Number((data.summary.asOfDate || "").slice(8, 10) || 28))
    : Math.max(1, Number((breakdown.period?.endDate || "").slice(8, 10) || 30))
  const dailyAvg = Math.round(spending / days)

  const notes: ReportNote[] = []

  if (breakdown.previousMonth) {
    const chg = Number(breakdown.changeAmount || 0)
    const prevName = formatMonthName(breakdown.previousMonth)
    notes.push({
      title: `Compared to ${prevName}`,
      text:
        chg > 0
          ? `Spending went up by ${fmtIDR(chg)} compared to last month (${fmtIDR(breakdown.previousTotal)}).`
          : chg < 0
          ? `We saved ${fmtIDR(Math.abs(chg))} compared to last month (${fmtIDR(breakdown.previousTotal)}).`
          : `Spending matched last month exactly (${fmtIDR(breakdown.previousTotal)}).`,
    })
  }

  notes.push({
    title: "Daily Average",
    text: `About ${fmtIDR(dailyAvg)} per day across ${breakdown.transactionCount || 0} expenses over ${days} days.`,
  })

  if (categories.length >= 2) {
    const top2Pct = (
      Number(categories[0].sharePercent) + Number(categories[1].sharePercent)
    ).toFixed(0)
    notes.push({
      title: "Main Spending Focus",
      text: `Around ${top2Pct}% of this month's spending went to ${categories[0].categoryLabel} and ${categories[1].categoryLabel}.`,
    })
  }

  if (excluded > 0) {
    notes.push({
      title: "Excluded Funds (Kept Separate)",
      text: `${fmtIDR(excluded)} in loans or shared capital was excluded so daily spending stays accurate.`,
    })
  }

  return { income, spending, excluded, net, dailyAvg, notes }
}

export function buildAnnualEvaluation(data: DashboardResponse) {
  const months = [...(data.monthlyBreakdowns || [])].sort((a, b) =>
    a.month.localeCompare(b.month)
  )
  const annual = data.annualSummary.matchedSummary
  const totalTx = Number(data.annualSummary.totalMatched || 0)

  const income = Number(annual.countedIncomeTotal || 0)
  const spending = Number(annual.countedExpenseTotal || 0)
  const excluded = Number(annual.excludedExpenseTotal || 0)
  const net = Number(annual.netCounted ?? income - spending)
  const pctSaved = income > 0 ? Math.round((net / income) * 100) : null

  const activeMonths = months.filter((m) => Number(m.total || 0) > 0)
  const avgMonthly = activeMonths.length
    ? Math.round(
        months.reduce((acc, m) => acc + Number(m.total || 0), 0) / activeMonths.length
      )
    : 0

  const peak = [...activeMonths].sort((a, b) => Number(b.total) - Number(a.total))[0]
  const lowest = [...activeMonths].sort((a, b) => Number(a.total) - Number(b.total))[0]

  const catMap = new Map<
    string,
    { category: string; categoryLabel: string; amount: number; count: number }
  >()
  months.forEach((m) => {
    ;(m.categories || []).forEach((c) => {
      const prev = catMap.get(c.category) || {
        category: c.category,
        categoryLabel: c.categoryLabel || c.category,
        amount: 0,
        count: 0,
      }
      prev.amount += Number(c.amount || 0)
      prev.count += Number(c.count || 0)
      catMap.set(c.category, prev)
    })
  })

  const totalSum = months.reduce((acc, m) => acc + Number(m.total || 0), 0) || 1
  const topCategories = [...catMap.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({
      ...c,
      sharePercent: Number(((c.amount / totalSum) * 100).toFixed(1)),
    }))

  const notes: ReportNote[] = [
    {
      title: `${data.activeYear} Full-Year Result`,
      text:
        net >= 0
          ? `Over the full year, we saved ${fmtIDR(net)}${pctSaved != null ? ` (${pctSaved}% of total income)` : ""}.`
          : `Full-year spending exceeded income by ${fmtIDR(Math.abs(net))}.`,
    },
  ]

  if (peak && lowest) {
    notes.push({
      title: "Highest & Lowest Months",
      text: `Highest spend was in ${formatMonthName(peak.month)} (${fmtIDR(peak.total)}) and lowest was in ${formatMonthName(lowest.month)} (${fmtIDR(lowest.total)}).`,
    })
  }

  notes.push({
    title: "Monthly Spending Average",
    text: `Average monthly spending across active months was ${fmtIDR(avgMonthly)}.`,
  })

  if (excluded > 0) {
    notes.push({
      title: "Excluded Capital & Loans",
      text: `${fmtIDR(excluded)} was kept separate as non-living expenses across ${data.activeYear}.`,
    })
  }

  return {
    income,
    spending,
    excluded,
    net,
    avgMonthly,
    totalTx,
    months,
    topCategories,
    notes,
  }
}

export interface CategoryMover {
  category: string
  label: string
  current: number
  previous: number
  delta: number
}

export function buildCategoryMovers(data: DashboardResponse) {
  const prevMonthKey = data.selectedBreakdown.previousMonth
  const prevBreakdown = data.monthlyBreakdowns.find((m) => m.month === prevMonthKey)
  const currCats = data.selectedBreakdown.categories || []
  const prevCats = prevBreakdown?.categories || []

  const map = new Map<
    string,
    { label: string; current: number; previous: number }
  >()

  currCats.forEach((c) => {
    map.set(c.category, {
      label: c.categoryLabel || c.category,
      current: Number(c.amount || 0),
      previous: 0,
    })
  })
  prevCats.forEach((c) => {
    const existing = map.get(c.category)
    if (existing) {
      existing.previous = Number(c.amount || 0)
    } else {
      map.set(c.category, {
        label: c.categoryLabel || c.category,
        current: 0,
        previous: Number(c.amount || 0),
      })
    }
  })

  const movers: CategoryMover[] = [...map.entries()].map(([category, v]) => ({
    category,
    label: v.label,
    current: v.current,
    previous: v.previous,
    delta: v.current - v.previous,
  }))

  const increases = movers
    .filter((m) => m.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3)

  const savings = movers
    .filter((m) => m.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 3)

  return {
    previousMonth: prevMonthKey,
    increases,
    savings,
    allMovers: movers.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)),
  }
}

const ESSENTIAL_KEYS = new Set([
  "housing_utilities",
  "Bills & Fees",
  "healthcare_insurance",
  "internet_data",
  "Education",
  "baby_kids",
  "transportation",
  "mortgage_payment",
  "installment_payment",
])

const FOOD_KEYS = new Set(["foods_groceries"])

export function getSpendingBucketId(
  category: string
): "essentials" | "food" | "lifestyle" {
  if (ESSENTIAL_KEYS.has(category)) return "essentials"
  if (FOOD_KEYS.has(category)) return "food"
  return "lifestyle"
}

export interface SpendingBucket {
  id: "essentials" | "food" | "lifestyle"
  label: string
  amount: number
  sharePercent: number
}

export function buildSpendingMix(
  categories: { category: string; amount: number }[]
): SpendingBucket[] {
  let essentials = 0
  let food = 0
  let lifestyle = 0

  categories.forEach((c) => {
    const amt = Number(c.amount || 0)
    const bucket = getSpendingBucketId(c.category)
    if (bucket === "essentials") essentials += amt
    else if (bucket === "food") food += amt
    else lifestyle += amt
  })

  const total = essentials + food + lifestyle
  const pct = (val: number) => (total > 0 ? Number(((val / total) * 100).toFixed(1)) : 0)

  return [
    { id: "essentials", label: "Bills & Essentials", amount: essentials, sharePercent: pct(essentials) },
    { id: "food", label: "Food & Groceries", amount: food, sharePercent: pct(food) },
    { id: "lifestyle", label: "Lifestyle & Flexible", amount: lifestyle, sharePercent: pct(lifestyle) },
  ]
}

export interface BudgetRow {
  category: string
  label: string
  limit: number
  spent: number
  remaining: number
  percentUsed: number
  overBudget: boolean
}

export function extractBudgetStatus(data: DashboardResponse) {
  const b = data.budgets
  const period = {
    daysElapsed: Number(b?.period?.daysElapsed || 0),
    daysLeft: Number(b?.period?.daysLeft || 0),
    totalDays: Number(b?.period?.totalDays || 30),
    percentElapsed: Number(b?.period?.percentElapsed || 0),
  }

  const normalize = (raw: NonNullable<DashboardResponse["budgets"]>["overall"]): BudgetRow | null => {
    if (!raw) return null
    const limit = Number(raw.limit ?? raw.amount ?? raw.budgetAmount ?? 0)
    const spent = Number(raw.spent ?? raw.spentAmount ?? 0)
    if (limit <= 0) return null
    const remaining = Number(raw.remaining ?? limit - spent)
    const percentUsed = Number(raw.percentUsed ?? Math.round((spent / limit) * 100))
    return {
      category: raw.category || "total",
      label: raw.categoryLabel || raw.label || raw.category || "Overall Budget",
      limit,
      spent,
      remaining,
      percentUsed,
      overBudget: Boolean(raw.overBudget ?? spent > limit),
    }
  }

  const overall = normalize(b?.overall || null)
  const items = (b?.categories || []).map(normalize).filter((x): x is BudgetRow => x !== null)

  return { period, overall, items }
}

export interface MetricComparison {
  key: "income" | "spending" | "net" | "savingRate"
  label: string
  current: number
  previous: number
  delta: number
  percentChange: number | null
  better: boolean | null
  verdict: string
}

export function buildMonthComparison(data: DashboardResponse) {
  const prevMonthKey = data.selectedBreakdown.previousMonth
  const currBreakdown = data.monthlyBreakdowns.find((m) => m.month === data.activeMonth)
  const prevBreakdown = data.monthlyBreakdowns.find((m) => m.month === prevMonthKey)

  const currIncome = Number(
    data.selectedMonthSummary.matchedSummary.countedIncomeTotal ??
      currBreakdown?.incomeTotal ??
      0
  )
  const currSpending = Number(
    data.selectedBreakdown.total ??
      data.selectedMonthSummary.matchedSummary.countedExpenseTotal ??
      0
  )
  const currNet = currIncome - currSpending
  const currSaveRate = currIncome > 0 ? Math.round((currNet / currIncome) * 100) : null

  const prevIncome = Number(prevBreakdown?.incomeTotal || 0)
  const prevSpending = Number(
    data.selectedBreakdown.previousTotal ?? prevBreakdown?.total ?? 0
  )
  const prevNet = prevIncome - prevSpending
  const prevSaveRate = prevIncome > 0 ? Math.round((prevNet / prevIncome) * 100) : null

  const pct = (curr: number, prev: number) =>
    prev > 0 ? Number((((curr - prev) / prev) * 100).toFixed(1)) : null

  const incPct = pct(currIncome, prevIncome)
  const spdPct = pct(currSpending, prevSpending)
  const netDelta = currNet - prevNet

  const rows: MetricComparison[] = [
    {
      key: "income",
      label: "Money In",
      current: currIncome,
      previous: prevIncome,
      delta: currIncome - prevIncome,
      percentChange: incPct,
      better: prevBreakdown ? currIncome >= prevIncome : null,
      verdict: !prevBreakdown
        ? "No prior month"
        : currIncome > prevIncome
        ? "Better"
        : currIncome < prevIncome
        ? "Lower"
        : "Same",
    },
    {
      key: "spending",
      label: "Money Out",
      current: currSpending,
      previous: prevSpending,
      delta: currSpending - prevSpending,
      percentChange: spdPct,
      better: prevBreakdown ? currSpending <= prevSpending : null,
      verdict: !prevBreakdown
        ? "No prior month"
        : currSpending < prevSpending
        ? "Better"
        : currSpending > prevSpending
        ? "Higher"
        : "Same",
    },
    {
      key: "net",
      label: "Net Balance",
      current: currNet,
      previous: prevNet,
      delta: netDelta,
      percentChange:
        prevNet !== 0
          ? Number(((netDelta / Math.abs(prevNet)) * 100).toFixed(1))
          : null,
      better: prevBreakdown ? currNet >= prevNet : null,
      verdict: !prevBreakdown
        ? "No prior month"
        : currNet > prevNet
        ? "Better"
        : currNet < prevNet
        ? "Worse"
        : "Same",
    },
    {
      key: "savingRate",
      label: "Saving Rate",
      current: currSaveRate ?? 0,
      previous: prevSaveRate ?? 0,
      delta: (currSaveRate ?? 0) - (prevSaveRate ?? 0),
      percentChange: null,
      better:
        currSaveRate != null && prevSaveRate != null
          ? currSaveRate >= prevSaveRate
          : currSaveRate != null
          ? currSaveRate >= 20
          : null,
      verdict:
        currSaveRate == null
          ? "No income"
          : currSaveRate >= 20
          ? "Healthy (20%+)"
          : currSaveRate >= 0
          ? "Fair"
          : "Deficit",
    },
  ]

  // Overall Cashflow Growth chart health status
  const annualNet = Number(data.annualSummary.matchedSummary.netCounted || 0)
  const cashflowHealth: {
    status: "healthy" | "watch" | "alert"
    label: string
    rule: string
  } =
    currIncome >= currSpending && annualNet >= 0
      ? {
          status: "healthy",
          label: "Healthy · Green above Spending",
          rule: "Green line (Income) should stay above Spending line, with Blue line (Cumulative Net) rising.",
        }
      : annualNet >= 0
      ? {
          status: "watch",
          label: "Watch · Spending above Income this month",
          rule: "Green line (Income) should stay above Spending line, with Blue line (Cumulative Net) rising.",
        }
      : {
          status: "alert",
          label: "Needs Attention · Spending above Income",
          rule: "Green line (Income) should stay above Spending line, with Blue line (Cumulative Net) rising.",
        }

  return {
    previousMonth: prevMonthKey,
    hasPrevious: Boolean(prevBreakdown),
    rows,
    byKey: {
      income: rows[0],
      spending: rows[1],
      net: rows[2],
      savingRate: rows[3],
    },
    cashflowHealth,
  }
}

export function evaluateBalanceSheetHealth(data: DashboardResponse): {
  status: "healthy" | "watch" | "alert"
  badge: string
  rule: string
  assets: number
  liabilities: number
  netWorth: number
  positiveCount: number
  negativeCount: number
} {
  const wallets = data.wallets?.wallets || []
  const positiveSum = wallets.reduce((acc, w) => (w.balance > 0 ? acc + Number(w.balance) : acc), 0)
  const negativeSum = wallets.reduce((acc, w) => (w.balance < 0 ? acc + Math.abs(Number(w.balance)) : acc), 0)
  const assets = Math.max(Number(data.summary.totalAssets || 0), positiveSum)
  const liabilities = Math.max(Number(data.summary.totalLiabilities || 0), negativeSum)
  const netWorth = Number(data.summary.netWorth ?? assets - liabilities)
  const positiveCount = wallets.filter((w) => w.balance > 0).length
  const negativeCount = wallets.filter((w) => w.balance < 0).length

  if (netWorth <= 0) {
    return {
      status: "alert",
      badge: "Needs Attention · Net Worth <= 0",
      rule: "Healthy: Assets exceed Liabilities (green bars far right), with no negative account balances.",
      assets,
      liabilities,
      netWorth,
      positiveCount,
      negativeCount,
    }
  }

  if (negativeCount > 0 || (assets > 0 && liabilities >= assets * 0.3)) {
    return {
      status: "watch",
      badge:
        negativeCount > 0
          ? `Watch · ${negativeCount} negative account`
          : "Watch · Liabilities above 30% of assets",
      rule: "Healthy: Assets exceed Liabilities (green bars far right), with no negative account balances.",
      assets,
      liabilities,
      netWorth,
      positiveCount,
      negativeCount,
    }
  }

  return {
    status: "healthy",
    badge:
      liabilities === 0
        ? "Healthy · Positive Net Worth, Zero Debt"
        : "Healthy · Assets Cover Liabilities",
    rule: "Healthy: Assets exceed Liabilities (green bars far right), with no negative account balances.",
    assets,
    liabilities,
    netWorth,
    positiveCount,
    negativeCount,
  }
}

export interface WrappedHighlights {
  topCategory: {
    label: string
    amount: number
    sharePercent: number
    count: number
  } | null
  topRepeatItem: {
    label: string
    count: number
    totalAmount: number
  } | null
  biggestSingleBuy: {
    label: string
    amount: number
    date: string
    categoryLabel: string
  } | null
  topWallet: {
    name: string
    totalAmount: number
    sharePercent: number
    count: number
  } | null
  zeroSpendDays: number
  trackedDays: number
  weekendSpend: number
  weekdaySpend: number
  weekendPercent: number
  weekdayPercent: number
  surplusMonths: number
  activeMonthsCount: number
  peakMonth: { month: string; total: number } | null
  calmestMonth: { month: string; total: number } | null
  topAnnualCategories: {
    category: string
    label: string
    amount: number
    sharePercent: number
    count: number
  }[]
}

export function buildWrappedHighlights(data: DashboardResponse): WrappedHighlights {
  const monthTxs = (data.selectedMonthSummary.transactions || []).filter(
    (t) => t.type === "expense" && !t.excludedFromReports
  )
  const totalMonthSpend = monthTxs.reduce((acc, t) => acc + Number(t.amount || 0), 0)

  const topCatRaw = data.selectedBreakdown.categories?.[0]
  const topCategory = topCatRaw
    ? {
        label: topCatRaw.categoryLabel || topCatRaw.category,
        amount: Number(topCatRaw.amount || 0),
        sharePercent: Number(topCatRaw.sharePercent || 0),
        count: Number(topCatRaw.count || 0),
      }
    : null

  // Most repeated purchase note
  const noteMap = new Map<string, { label: string; count: number; totalAmount: number }>()
  monthTxs.forEach((tx) => {
    const raw = (tx.description || "").trim()
    if (!raw || raw === "-") return
    const key = raw.toLowerCase()
    const prev = noteMap.get(key) || { label: raw, count: 0, totalAmount: 0 }
    prev.count += 1
    prev.totalAmount += Number(tx.amount || 0)
    noteMap.set(key, prev)
  })
  const topRepeatItem =
    [...noteMap.values()].sort(
      (a, b) => b.count - a.count || b.totalAmount - a.totalAmount
    )[0] || null

  // Biggest single purchase
  const sortedByAmt = [...monthTxs].sort((a, b) => Number(b.amount) - Number(a.amount))
  const biggestSingleBuy = sortedByAmt[0]
    ? {
        label: sortedByAmt[0].description?.trim() || sortedByAmt[0].categoryLabel || "-",
        amount: Number(sortedByAmt[0].amount || 0),
        date: sortedByAmt[0].date,
        categoryLabel: sortedByAmt[0].categoryLabel || sortedByAmt[0].category,
      }
    : null

  // Top payment wallet
  const walletMap = new Map<string, { name: string; totalAmount: number; count: number }>()
  monthTxs.forEach((tx) => {
    const name = tx.cardName || "Manual / BCA"
    const prev = walletMap.get(name) || { name, totalAmount: 0, count: 0 }
    prev.totalAmount += Number(tx.amount || 0)
    prev.count += 1
    walletMap.set(name, prev)
  })
  const topWalletRaw = [...walletMap.values()].sort(
    (a, b) => b.totalAmount - a.totalAmount
  )[0]
  const topWallet = topWalletRaw
    ? {
        ...topWalletRaw,
        sharePercent:
          totalMonthSpend > 0
            ? Math.round((topWalletRaw.totalAmount / totalMonthSpend) * 100)
            : 0,
      }
    : null

  // Zero-spend days & weekend/weekday split
  const isCurrent = data.summary.month === data.activeMonth
  const [yrStr, moStr] = data.activeMonth.split("-")
  const daysInMonth =
    yrStr && moStr ? new Date(Number(yrStr), Number(moStr), 0).getDate() : 30
  const trackedDays = isCurrent
    ? Math.max(1, Number((data.summary.asOfDate || "").slice(8, 10) || daysInMonth))
    : daysInMonth
  const spendDates = new Set(monthTxs.map((t) => t.date).filter(Boolean))
  const zeroSpendDays = Math.max(0, trackedDays - spendDates.size)

  let weekendSpend = 0
  let weekdaySpend = 0
  monthTxs.forEach((tx) => {
    if (!tx.date) return
    const day = new Date(`${tx.date}T12:00:00Z`).getUTCDay()
    const amt = Number(tx.amount || 0)
    if (day === 0 || day === 6) weekendSpend += amt
    else weekdaySpend += amt
  })
  const totalDaySplit = weekendSpend + weekdaySpend
  const weekendPercent =
    totalDaySplit > 0 ? Math.round((weekendSpend / totalDaySplit) * 100) : 0
  const weekdayPercent = totalDaySplit > 0 ? 100 - weekendPercent : 0

  // Annual summary metrics
  const months = [...(data.monthlyBreakdowns || [])].sort((a, b) =>
    a.month.localeCompare(b.month)
  )
  const activeMonths = months.filter(
    (m) => Number(m.total || 0) > 0 || Number(m.incomeTotal || 0) > 0
  )
  const surplusMonths = activeMonths.filter((m) => {
    const net = Number(m.netSavings ?? Number(m.incomeTotal || 0) - Number(m.total || 0))
    return net >= 0
  }).length

  const spendMonths = months.filter((m) => Number(m.total || 0) > 0)
  const peakRaw = [...spendMonths].sort((a, b) => Number(b.total) - Number(a.total))[0]
  const calmRaw = [...spendMonths].sort((a, b) => Number(a.total) - Number(b.total))[0]

  const annualEval = buildAnnualEvaluation(data)

  return {
    topCategory,
    topRepeatItem,
    biggestSingleBuy,
    topWallet,
    zeroSpendDays,
    trackedDays,
    weekendSpend,
    weekdaySpend,
    weekendPercent,
    weekdayPercent,
    surplusMonths,
    activeMonthsCount: activeMonths.length,
    peakMonth: peakRaw ? { month: peakRaw.month, total: Number(peakRaw.total) } : null,
    calmestMonth: calmRaw ? { month: calmRaw.month, total: Number(calmRaw.total) } : null,
    topAnnualCategories: annualEval.topCategories.slice(0, 5).map((c) => ({
      category: c.category,
      label: c.categoryLabel,
      amount: c.amount,
      sharePercent: c.sharePercent,
      count: c.count,
    })),
  }
}

export const CHART_HEALTH_RULES = {
  cashflowGrowth:
    "Healthy: Green line (Income) stays above Spending line, and Blue dashed line (Cumulative Net) slopes upward.",
  spendVsActivity:
    "Healthy: Lower bars with steady Blue line means lower cost per purchase. Tall bar + low line means big ticket buys.",
  dailyPace:
    "Healthy: Gentle, smooth Green cumulative curve. Steep jumps indicate high-spend days to inspect.",
  expenseScatter:
    "Healthy: Dots stay clustered near the bottom. Isolated high dots are outlier purchases to review.",
  annualScatter:
    "Healthy: Dots closer to bottom-left mean fewer transactions and lower total spend.",
  balanceSheet:
    "Healthy: Green positive bars stay comfortably above zero with Net Worth growing and no red overdrawn accounts.",
  categoryDonut:
    "Healthy: Balanced slices with no single category dominating over 45% of total monthly spending.",
} as const


