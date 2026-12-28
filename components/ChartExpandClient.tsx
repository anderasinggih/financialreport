"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PageReveal } from "@/components/MotionPrimitives"
import {
  AnnualMonthScatterChart,
  BalanceSheetChart,
  buildDailySeries,
  buildGrowthSeries,
  CashflowGrowthLineChart,
  CategoryBarChart,
  CategoryDonutChart,
  DailyCumulativeComboChart,
  MonthlyExpenseScatterChart,
  SpendVsCountComboChart,
} from "@/components/ReportCharts"
import { ChartHealthNote, MetricCard } from "@/components/ReportSlides"
import { SpotlightGroup } from "@/components/Spotlight"
import { TransactionDetailDialog } from "@/components/TransactionDetailDialog"
import {
  buildCategoryMovers,
  CHART_HEALTH_RULES,
  evaluateBalanceSheetHealth,
} from "@/lib/analysis"
import { getDashboard, type DashboardResponse, type TransactionItem } from "@/lib/api"
import { fmtIDR, formatMonthName } from "@/lib/format"
import { useIsClient } from "@/lib/useClient"
import { cn } from "cn"

const CHART_META: Record<
  string,
  { eyebrow: string; title: string; subtitle: string; defaultTab: string }
> = {
  "cashflow-growth": {
    eyebrow: "Growth Analysis",
    title: "Cashflow Growth (6 Months)",
    subtitle: "Compare income, spending, and cumulative savings over recent months",
    defaultTab: "0",
  },
  "spend-vs-activity": {
    eyebrow: "Spending Behavior",
    title: "Spending vs Activity (6 Months)",
    subtitle: "Check whether high spending comes from frequent purchases or large tickets",
    defaultTab: "0",
  },
  "daily-pace": {
    eyebrow: "Monthly Pacing",
    title: "Daily Pace & Cumulative Spend",
    subtitle: "Day-by-day spend rate and cumulative total across the month",
    defaultTab: "1",
  },
  "expense-scatter": {
    eyebrow: "Outlier Audit",
    title: "Expense Scatter (Day vs Amount)",
    subtitle: "Inspect every single purchase and review your largest expenses below",
    defaultTab: "1",
  },
  "monthly-categories": {
    eyebrow: "Category Audit",
    title: "Monthly Category Breakdown",
    subtitle: "Full list of spending categories and average cost per transaction",
    defaultTab: "1",
  },
  "annual-growth": {
    eyebrow: "Full-Year Growth",
    title: "Full-Year Cashflow Growth",
    subtitle: "12-month trajectory of money in, living spend, and cumulative net savings",
    defaultTab: "2",
  },
  "annual-spend-vs-activity": {
    eyebrow: "Annual Frequency",
    title: "Monthly Spend vs Activity",
    subtitle: "Compare monthly spending against transaction volume across the year",
    defaultTab: "2",
  },
  "annual-scatter": {
    eyebrow: "Correlation View",
    title: "Monthly Scatter (Count vs Spend)",
    subtitle: "See how purchase count relates to total monthly spend across all months",
    defaultTab: "2",
  },
  "top-categories": {
    eyebrow: "Annual Categories",
    title: "Annual Spending Categories",
    subtitle: "Complete breakdown of categories across the full year",
    defaultTab: "2",
  },
  "category-movers": {
    eyebrow: "Month-over-Month Audit",
    title: "Category Increases & Savings",
    subtitle: "Compare every spending category against the previous month",
    defaultTab: "1",
  },
  "balance-sheet": {
    eyebrow: "Financial Health",
    title: "Balance Sheet & Accounts",
    subtitle: "Compare assets, liabilities, and account balances to check overall stability",
    defaultTab: "0",
  },
}

export function ChartExpandClient({ slug }: { slug: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const monthParam = searchParams.get("month") || ""
  const fromTab = searchParams.get("fromTab") || CHART_META[slug]?.defaultTab || "0"

  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useIsClient()
  const isDark = mounted && resolvedTheme === "dark"

  const [data, setData] = useState<DashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null)

  const load = useCallback(
    async (forceFresh = false, silent = false) => {
      try {
        if (!silent) setLoading(true)
        setError(null)
        const dash = await getDashboard(monthParam || undefined, forceFresh)
        setData(dash)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load chart data")
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [monthParam]
  )

  useEffect(() => {
    const startId = window.setTimeout(() => {
      void load(false)
    }, 0)
    const id = window.setInterval(() => {
      void load(false, true)
    }, 60_000)
    return () => {
      window.clearTimeout(startId)
      window.clearInterval(id)
    }
  }, [load])

  const meta = CHART_META[slug] || {
    eyebrow: "Chart Analysis",
    title: "Detailed Breakdown",
    subtitle: "Interactive financial analysis",
    defaultTab: "0",
  }

  const backHref = `/?tab=${encodeURIComponent(fromTab)}${
    monthParam ? `&month=${encodeURIComponent(monthParam)}` : ""
  }`

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <div className="w-full px-[13px] py-[13px] pb-[34px] sm:px-[21px] sm:py-[21px] lg:px-[34px]">
        <header className="mb-[21px] flex flex-col gap-[13px] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-[8px] sm:hidden">
            <Link href={backHref}>
              <Button variant="outline" size="sm">
                Back
              </Button>
            </Link>
            <div className="flex items-center gap-[8px]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTheme(isDark ? "light" : "dark")}
                aria-label="Toggle theme"
              >
                {isDark ? "Light" : "Dark"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => load(true)}
                disabled={loading}
              >
                {loading ? "Syncing" : "Refresh"}
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-[13px]">
            <Link href={backHref} className="hidden sm:inline-flex">
              <Button variant="outline" size="sm">
                Back
              </Button>
            </Link>
            <div className="min-w-0">
              <p className="text-[13px] leading-[21px] text-muted-foreground">
                {meta.eyebrow}
              </p>
              <h1 className="text-[21px] leading-[29px] font-bold tracking-tight">
                {meta.title}
              </h1>
            </div>
          </div>

          <div className="hidden items-center gap-[8px] sm:flex">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label="Toggle theme"
            >
              {isDark ? "Light" : "Dark"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => load(true)}
              disabled={loading}
            >
              {loading ? "Syncing" : "Refresh"}
            </Button>
          </div>
        </header>

        {error && (
          <div className="mb-[13px] rounded-[8px] border border-destructive/40 bg-destructive/10 px-[13px] py-[8px] text-[13px] leading-[21px] text-destructive">
            {error}
          </div>
        )}

        {!data ? (
          <div className="py-[89px] text-center text-[13px] leading-[21px] text-muted-foreground">
            Loading chart analysis...
          </div>
        ) : (
          <PageReveal zoom>
            <ExpandedBody
              slug={slug}
              subtitle={meta.subtitle}
              data={data}
              onSelectTransaction={setSelectedTx}
              onJumpTransactions={(catKey) =>
                router.push(
                  `/?tab=3&month=${encodeURIComponent(data.activeMonth)}&category=${encodeURIComponent(catKey)}`
                )
              }
            />
          </PageReveal>
        )}

        <TransactionDetailDialog
          transaction={selectedTx}
          context={data?.context}
          onClose={() => setSelectedTx(null)}
          onChanged={async () => {
            await load(true)
          }}
        />
      </div>
    </div>
  )
}

function ExpandedBody({
  slug,
  subtitle,
  data,
  onSelectTransaction,
  onJumpTransactions,
}: {
  slug: string
  subtitle: string
  data: DashboardResponse
  onSelectTransaction: (tx: TransactionItem) => void
  onJumpTransactions: (catKey: string) => void
}) {
  const allMonths = [...(data.monthlyBreakdowns || [])].sort((a, b) =>
    a.month.localeCompare(b.month)
  )
  const recent6 = allMonths.slice(-6)
  const monthTxs = data.selectedMonthSummary.transactions || []

  if (
    slug === "cashflow-growth" ||
    slug === "spend-vs-activity" ||
    slug === "annual-growth" ||
    slug === "annual-spend-vs-activity" ||
    slug === "annual-scatter"
  ) {
    const scope =
      slug === "cashflow-growth" || slug === "spend-vs-activity" ? recent6 : allMonths
    const series = buildGrowthSeries(scope)
    const totalIncome = series.reduce((a, b) => a + b.income, 0)
    const totalSpend = series.reduce((a, b) => a + b.spending, 0)
    const net = totalIncome - totalSpend
    const totalTx = series.reduce((a, b) => a + b.txCount, 0)
    const avgTicket = totalTx > 0 ? Math.round(totalSpend / totalTx) : 0
    const saveRate = totalIncome > 0 ? Math.round((net / totalIncome) * 100) : null
    const peak = [...series].sort((a, b) => b.spending - a.spending)[0]

    return (
      <div className="space-y-[21px]">
        <SpotlightGroup showBanner className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Total Income"
            value={fmtIDR(totalIncome)}
            note={`${series.length} months`}
            detail={`Avg ${fmtIDR(Math.round(totalIncome / Math.max(1, series.length)))} / month`}
            tone="positive"
          />
          <MetricCard
            label="Total Spending"
            value={fmtIDR(totalSpend)}
            note={peak ? `Peak: ${peak.fullName}` : "-"}
            detail={peak ? `Peak ${fmtIDR(peak.spending)} (${peak.txCount}x)` : undefined}
          />
          <MetricCard
            label="Net Cashflow"
            value={fmtIDR(net)}
            note={saveRate != null ? `${saveRate}% saving rate` : "No income recorded"}
            detail={`In ${fmtIDR(totalIncome)} − Out ${fmtIDR(totalSpend)}`}
            tone={net >= 0 ? "positive" : "negative"}
          />
          <MetricCard
            label="Avg per Expense"
            value={fmtIDR(avgTicket)}
            note={`${totalTx} expense transactions`}
            detail={`Across ${series.length} months (${Math.round(totalTx / Math.max(1, series.length))}x/mo)`}
          />
        </SpotlightGroup>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{formatMonthName(data.activeMonth)} Context</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0">
            {(slug === "cashflow-growth" || slug === "annual-growth") && (
              <>
                <CashflowGrowthLineChart months={scope} height="analyze" />
                <ChartHealthNote
                  rule={CHART_HEALTH_RULES.cashflowGrowth}
                  status={net >= 0 ? "healthy" : "alert"}
                  badge={net >= 0 ? "Healthy · Net Surplus" : "Watch · Net Outflow"}
                />
              </>
            )}
            {(slug === "spend-vs-activity" || slug === "annual-spend-vs-activity") && (
              <>
                <SpendVsCountComboChart
                  months={scope}
                  activeMonth={data.activeMonth}
                  height="analyze"
                />
                <ChartHealthNote rule={CHART_HEALTH_RULES.spendVsActivity} />
              </>
            )}
            {slug === "annual-scatter" && (
              <>
                <AnnualMonthScatterChart months={scope} height="analyze" />
                <ChartHealthNote rule={CHART_HEALTH_RULES.annualScatter} />
              </>
            )}
          </CardContent>
        </Card>

        <div className="divide-y divide-border rounded-[13px] border bg-card md:hidden">
          {series.map((row) => (
            <div key={row.month} className="space-y-[8px] p-[13px]">
              <div className="flex items-center justify-between gap-[8px]">
                <p className="text-[13px] leading-[21px] font-semibold">{row.fullName}</p>
                <p
                  className={cn(
                    "tabular text-[13px] leading-[21px] font-semibold",
                    row.net >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  )}
                >
                  {fmtIDR(row.net)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-x-[13px] gap-y-[5px] text-[13px] leading-[21px]">
                <p className="text-muted-foreground">
                  In:{" "}
                  <span className="tabular font-medium text-emerald-600 dark:text-emerald-400">
                    {fmtIDR(row.income)}
                  </span>
                </p>
                <p className="text-right text-muted-foreground">
                  Out: <span className="tabular font-medium text-foreground">{fmtIDR(row.spending)}</span>
                </p>
                <p className="text-muted-foreground">
                  Cumul: <span className="tabular font-medium">{fmtIDR(row.cumulativeNet)}</span>
                </p>
                <p className="text-right text-muted-foreground">
                  {row.txCount}x · Avg {fmtIDR(row.avgTicket)}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead className="text-right">Income</TableHead>
                <TableHead className="text-right">Spending</TableHead>
                <TableHead className="text-right">Net Balance</TableHead>
                <TableHead className="text-right">Cumulative Net</TableHead>
                <TableHead className="text-right">Expenses</TableHead>
                <TableHead className="text-right">Avg Ticket</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {series.map((row) => (
                <TableRow key={row.month}>
                  <TableCell className="font-medium">{row.fullName}</TableCell>
                  <TableCell className="tabular text-right text-emerald-600 dark:text-emerald-400">
                    {fmtIDR(row.income)}
                  </TableCell>
                  <TableCell className="tabular text-right">{fmtIDR(row.spending)}</TableCell>
                  <TableCell
                    className={cn(
                      "tabular text-right font-medium",
                      row.net >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    )}
                  >
                    {fmtIDR(row.net)}
                  </TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">
                    {fmtIDR(row.cumulativeNet)}
                  </TableCell>
                  <TableCell className="tabular text-right">{row.txCount}x</TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">
                    {fmtIDR(row.avgTicket)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  if (slug === "daily-pace") {
    const daily = buildDailySeries(monthTxs)
    const activeDays = daily.filter((d) => d.dailySpend > 0)
    const total = daily.length ? daily[daily.length - 1].cumulativeSpend : 0
    const avgDay = activeDays.length ? Math.round(total / activeDays.length) : 0
    const peak = [...daily].sort((a, b) => b.dailySpend - a.dailySpend)[0]

    return (
      <div className="space-y-[21px]">
        <SpotlightGroup showBanner className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Month Cumulative"
            value={fmtIDR(total)}
            note={formatMonthName(data.activeMonth)}
            detail={`${activeDays.length} active spending days recorded`}
          />
          <MetricCard
            label="Active Spend Days"
            value={`${activeDays.length} days`}
            note={`Out of ${daily.length} days tracked`}
            detail={`${Math.max(0, daily.length - activeDays.length)} zero-spend days`}
          />
          <MetricCard
            label="Avg on Spend Days"
            value={fmtIDR(avgDay)}
            note="Excluding zero-spend days"
            detail={`Overall daily mean: ${fmtIDR(daily.length ? Math.round(total / daily.length) : 0)}/day`}
          />
          <MetricCard
            label="Biggest Day"
            value={peak ? fmtIDR(peak.dailySpend) : "-"}
            note={peak ? `Day ${peak.day}` : "-"}
            detail={peak && total > 0 ? `${Math.round((peak.dailySpend / total) * 100)}% of monthly spend` : undefined}
          />
        </SpotlightGroup>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{formatMonthName(data.activeMonth)} Daily Pace</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0">
            <DailyCumulativeComboChart transactions={monthTxs} height="analyze" />
            <ChartHealthNote rule={CHART_HEALTH_RULES.dailyPace} />
          </CardContent>
        </Card>

        <div className="divide-y divide-border rounded-[13px] border bg-card md:hidden">
          {activeDays.map((d) => (
            <div key={d.day} className="flex items-center justify-between gap-[13px] p-[13px]">
              <div className="min-w-0 space-y-[3px]">
                <p className="tabular text-[13px] leading-[21px] font-semibold">
                  Day {d.day} ({d.date})
                </p>
                <p className="text-[13px] leading-[21px] text-muted-foreground">
                  {d.count}x transactions
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="tabular text-[13px] leading-[21px] font-semibold">
                  {fmtIDR(d.dailySpend)}
                </p>
                <p className="tabular text-[13px] leading-[21px] text-muted-foreground">
                  Cumul {fmtIDR(d.cumulativeSpend)}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead className="text-right">Transactions</TableHead>
                <TableHead className="text-right">Daily Spend</TableHead>
                <TableHead className="text-right">Cumulative Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeDays.map((d) => (
                <TableRow key={d.day}>
                  <TableCell className="tabular font-medium">
                    Day {d.day} ({d.date})
                  </TableCell>
                  <TableCell className="tabular text-right">{d.count}x</TableCell>
                  <TableCell className="tabular text-right">{fmtIDR(d.dailySpend)}</TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">
                    {fmtIDR(d.cumulativeSpend)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  if (slug === "expense-scatter") {
    const expenses = monthTxs
      .filter((t) => t.type === "expense" && !t.excludedFromReports)
      .sort((a, b) => Number(b.amount) - Number(a.amount))
    const total = expenses.reduce((acc, t) => acc + Number(t.amount || 0), 0)
    const avg = expenses.length ? Math.round(total / expenses.length) : 0
    const largest = expenses[0]
    const aboveAvg = expenses.filter((t) => Number(t.amount) > avg).length

    return (
      <div className="space-y-[21px]">
        <SpotlightGroup showBanner className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Expenses Plotted"
            value={`${expenses.length}`}
            note={formatMonthName(data.activeMonth)}
            detail={`Total ${fmtIDR(total)} across ${expenses.length} items`}
          />
          <MetricCard
            label="Average Expense"
            value={fmtIDR(avg)}
            note="Mean purchase amount"
            detail={`${expenses.length - aboveAvg} items below monthly mean`}
          />
          <MetricCard
            label="Largest Purchase"
            value={largest ? fmtIDR(largest.amount) : "-"}
            note={largest ? largest.description || largest.categoryLabel || "-" : "-"}
            detail={largest ? `${largest.date} · ${largest.categoryLabel || largest.category}` : undefined}
          />
          <MetricCard
            label="Above Average"
            value={`${aboveAvg} items`}
            note="Purchases above monthly mean"
            detail={`${expenses.length > 0 ? Math.round((aboveAvg / expenses.length) * 100) : 0}% of total transactions`}
          />
        </SpotlightGroup>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{formatMonthName(data.activeMonth)} Scatter Audit</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0">
            <MonthlyExpenseScatterChart transactions={monthTxs} height="analyze" />
            <ChartHealthNote rule={CHART_HEALTH_RULES.expenseScatter} />
          </CardContent>
        </Card>

        <div className="divide-y divide-border rounded-[13px] border bg-card md:hidden">
          {expenses.map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => onSelectTransaction(tx)}
              className="flex w-full items-start justify-between gap-[13px] p-[13px] text-left transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0 space-y-[3px]">
                <p className="truncate text-[13px] leading-[21px] font-medium">
                  {tx.description || "-"}
                </p>
                <p className="text-[13px] leading-[21px] text-muted-foreground">
                  <span className="tabular">{tx.date}</span> · {tx.categoryLabel || tx.category} ·{" "}
                  {tx.cardName || "Manual / BCA"}
                </p>
              </div>
              <span className="tabular shrink-0 text-[13px] leading-[21px] font-semibold text-red-600 dark:text-red-400">
                -{fmtIDR(tx.amount)}
              </span>
            </button>
          ))}
        </div>

        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Note</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Account</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.map((tx) => (
                <TableRow
                  key={tx.id}
                  className="cursor-pointer"
                  onClick={() => onSelectTransaction(tx)}
                >
                  <TableCell className="tabular text-muted-foreground">{tx.date}</TableCell>
                  <TableCell className="font-medium">{tx.description || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {tx.categoryLabel || tx.category}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {tx.cardName || "Manual / BCA"}
                  </TableCell>
                  <TableCell className="tabular text-right font-medium text-red-600 dark:text-red-400">
                    -{fmtIDR(tx.amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  if (slug === "category-movers") {
    const movers = buildCategoryMovers(data)
    const prevName = movers.previousMonth ? formatMonthName(movers.previousMonth) : "Last Month"
    const topInc = movers.increases[0]
    const topSav = movers.savings[0]
    const netDelta = Number(data.selectedBreakdown.changeAmount || 0)

    return (
      <div className="space-y-[21px]">
        <SpotlightGroup showBanner className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label={formatMonthName(data.activeMonth)}
            value={fmtIDR(data.selectedBreakdown.total)}
            note="Total spending this month"
            detail={`Delta ${netDelta >= 0 ? "+" : "-"}${fmtIDR(Math.abs(netDelta))} vs ${prevName}`}
          />
          <MetricCard
            label={prevName}
            value={fmtIDR(data.selectedBreakdown.previousTotal)}
            note="Previous month total"
            detail="Baseline month for comparison"
          />
          <MetricCard
            label="Biggest Increase"
            value={topInc ? `+${fmtIDR(topInc.delta)}` : "-"}
            note={topInc ? topInc.label : "No increases"}
            detail={topInc ? `${fmtIDR(topInc.previous)} → ${fmtIDR(topInc.current)}` : undefined}
            tone={topInc ? "negative" : undefined}
          />
          <MetricCard
            label="Biggest Saving"
            value={topSav ? `-${fmtIDR(Math.abs(topSav.delta))}` : "-"}
            note={topSav ? topSav.label : netDelta < 0 ? "Overall down" : "No drops"}
            detail={topSav ? `${fmtIDR(topSav.previous)} → ${fmtIDR(topSav.current)}` : undefined}
            tone={topSav ? "positive" : undefined}
          />
        </SpotlightGroup>

        <div className="divide-y divide-border rounded-[13px] border bg-card md:hidden">
          {movers.allMovers.map((m) => (
            <button
              key={m.category}
              type="button"
              onClick={() => onJumpTransactions(m.category)}
              className="flex w-full items-start justify-between gap-[13px] p-[13px] text-left transition-colors hover:bg-muted/40"
            >
              <div className="min-w-0 space-y-[3px]">
                <p className="truncate text-[13px] leading-[21px] font-medium">{m.label}</p>
                <p className="tabular text-[13px] leading-[21px] text-muted-foreground">
                  {fmtIDR(m.previous)} → {fmtIDR(m.current)}
                </p>
              </div>
              <span
                className={cn(
                  "tabular shrink-0 text-[13px] leading-[21px] font-semibold",
                  m.delta > 0 && "text-red-600 dark:text-red-400",
                  m.delta < 0 && "text-emerald-600 dark:text-emerald-400"
                )}
              >
                {m.delta > 0 ? "+" : m.delta < 0 ? "-" : ""}
                {fmtIDR(Math.abs(m.delta))}
              </span>
            </button>
          ))}
        </div>

        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">{prevName}</TableHead>
                <TableHead className="text-right">{formatMonthName(data.activeMonth)}</TableHead>
                <TableHead className="text-right">Difference</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movers.allMovers.map((m) => (
                <TableRow
                  key={m.category}
                  className="cursor-pointer"
                  onClick={() => onJumpTransactions(m.category)}
                >
                  <TableCell className="font-medium">{m.label}</TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">
                    {fmtIDR(m.previous)}
                  </TableCell>
                  <TableCell className="tabular text-right font-medium">
                    {fmtIDR(m.current)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "tabular text-right font-medium",
                      m.delta > 0 && "text-red-600 dark:text-red-400",
                      m.delta < 0 && "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {m.delta > 0 ? "+" : m.delta < 0 ? "-" : ""}
                    {fmtIDR(Math.abs(m.delta))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  if (slug === "balance-sheet") {
    const wallets = [...(data.wallets?.wallets || [])].sort(
      (a, b) => Number(b.balance || 0) - Number(a.balance || 0)
    )
    const health = evaluateBalanceSheetHealth(data)

    return (
      <div className="space-y-[21px]">
        <SpotlightGroup showBanner className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Total Assets"
            value={fmtIDR(health.assets)}
            note={`${health.positiveCount} positive accounts`}
            detail={`Across ${health.positiveCount} healthy balances`}
            tone="positive"
          />
          <MetricCard
            label="Total Liabilities"
            value={fmtIDR(health.liabilities)}
            note={health.liabilities === 0 ? "No debt recorded" : "Debt & negative balances"}
            detail={`${health.negativeCount} negative account(s)`}
            tone={health.liabilities > 0 ? "negative" : undefined}
          />
          <MetricCard
            label="Net Worth"
            value={fmtIDR(health.netWorth)}
            note="Assets minus liabilities"
            detail={`In ${fmtIDR(health.assets)} − Debt ${fmtIDR(health.liabilities)}`}
            tone={health.netWorth >= 0 ? "positive" : "negative"}
          />
          <MetricCard
            label="Account Health"
            value={health.negativeCount === 0 ? "All Healthy" : `${health.negativeCount} Negative`}
            note={`${wallets.length} active accounts`}
            detail={health.badge}
            tone={health.negativeCount === 0 ? "positive" : "negative"}
          />
        </SpotlightGroup>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Balance Sheet (Neraca)</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0">
            <BalanceSheetChart
              wallets={wallets}
              assets={health.assets}
              liabilities={health.liabilities}
              netWorth={health.netWorth}
              height="analyze"
            />
            <ChartHealthNote
              rule={health.rule}
              status={health.status}
              badge={health.badge}
            />
          </CardContent>
        </Card>

        <div className="divide-y divide-border rounded-[13px] border bg-card md:hidden">
          {wallets.map((w) => {
            const share =
              health.assets > 0 && w.balance > 0
                ? ((w.balance / health.assets) * 100).toFixed(1)
                : "0.0"
            return (
              <div key={w.id} className="flex items-center justify-between gap-[13px] p-[13px]">
                <div className="min-w-0 space-y-[3px]">
                  <p className="truncate text-[13px] leading-[21px] font-medium">{w.name}</p>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    {w.type} · {w.transactionCount}x · {share}% of assets
                  </p>
                </div>
                <span
                  className={cn(
                    "tabular shrink-0 text-[13px] leading-[21px] font-semibold",
                    w.balance >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  )}
                >
                  {fmtIDR(w.balance)}
                </span>
              </div>
            )
          })}
        </div>

        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Transactions</TableHead>
                <TableHead className="text-right">Asset Share</TableHead>
                <TableHead className="text-right">Status</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {wallets.map((w) => {
                const share =
                  health.assets > 0 && w.balance > 0
                    ? `${((w.balance / health.assets) * 100).toFixed(1)}%`
                    : "0.0%"
                return (
                  <TableRow key={w.id}>
                    <TableCell className="font-medium">{w.name}</TableCell>
                    <TableCell className="capitalize text-muted-foreground">{w.type}</TableCell>
                    <TableCell className="tabular text-right">{w.transactionCount}x</TableCell>
                    <TableCell className="tabular text-right text-muted-foreground">{share}</TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-medium",
                        w.balance >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      )}
                    >
                      {w.balance >= 0 ? "Healthy" : "Negative"}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "tabular text-right font-semibold",
                        w.balance < 0 && "text-red-600 dark:text-red-400"
                      )}
                    >
                      {fmtIDR(w.balance)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  // Monthly or Annual category breakdown
  const isAnnual = slug === "top-categories"
  let catRows: {
    category: string
    label: string
    amount: number
    count: number
    sharePercent: number
  }[] = []

  if (isAnnual) {
    const map = new Map<
      string,
      { category: string; label: string; amount: number; count: number }
    >()
    allMonths.forEach((m) => {
      ;(m.categories || []).forEach((c) => {
        const prev = map.get(c.category) || {
          category: c.category,
          label: c.categoryLabel || c.category,
          amount: 0,
          count: 0,
        }
        prev.amount += Number(c.amount || 0)
        prev.count += Number(c.count || 0)
        map.set(c.category, prev)
      })
    })
    const grandTotal = [...map.values()].reduce((a, b) => a + b.amount, 0) || 1
    catRows = [...map.values()]
      .sort((a, b) => b.amount - a.amount)
      .map((c) => ({
        ...c,
        sharePercent: Number(((c.amount / grandTotal) * 100).toFixed(1)),
      }))
  } else {
    catRows = (data.selectedBreakdown.categories || []).map((c) => ({
      category: c.category,
      label: c.categoryLabel || c.category,
      amount: Number(c.amount || 0),
      count: Number(c.count || 0),
      sharePercent: Number(c.sharePercent || 0),
    }))
  }

  const totalCatSpend = catRows.reduce((a, b) => a + b.amount, 0)
  const top = catRows[0]
  const top3Share = catRows
    .slice(0, 3)
    .reduce((a, b) => a + b.sharePercent, 0)
    .toFixed(1)

  return (
    <div className="space-y-[21px]">
      <SpotlightGroup showBanner className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total Spend"
          value={fmtIDR(totalCatSpend)}
          note={isAnnual ? `${data.activeYear} full year` : formatMonthName(data.activeMonth)}
          detail={`Across ${catRows.reduce((a, b) => a + b.count, 0)} expenses`}
        />
        <MetricCard
          label="Top Category"
          value={top ? top.label : "-"}
          note={top ? fmtIDR(top.amount) : "-"}
          detail={top ? `${top.sharePercent}% share (${top.count}x)` : undefined}
        />
        <MetricCard
          label="Top 3 Share"
          value={`${top3Share}%`}
          note="Concentration of top 3 needs"
          detail={catRows.slice(0, 3).map((c) => c.label).join(", ") || undefined}
        />
        <MetricCard
          label="Categories Active"
          value={`${catRows.length}`}
          note="Click any row or bar to filter"
          detail={top ? `#1 ${top.label} leads spending` : undefined}
        />
      </SpotlightGroup>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              {isAnnual ? `${data.activeYear} Category Share` : `${formatMonthName(data.activeMonth)} Category Share`}
            </CardTitle>
            <CardDescription>Proportion of top spending categories</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0">
            <CategoryDonutChart
              items={catRows}
              centerLabel={isAnnual ? `${data.activeYear} Spend` : "Month Spend"}
              transactions={isAnnual ? undefined : monthTxs}
              topByCategory={isAnnual ? data.annualTopByCategory : undefined}
              onSelect={onJumpTransactions}
            />
            <ChartHealthNote
              rule={CHART_HEALTH_RULES.categoryDonut}
              status={top && top.sharePercent > 45 ? "watch" : "healthy"}
              badge={
                top && top.sharePercent > 45
                  ? `Watch · ${top.label} is ${top.sharePercent}%`
                  : "Balanced Category Mix"
              }
            />
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{isAnnual ? `${data.activeYear} Categories` : `${formatMonthName(data.activeMonth)} Categories`}</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0">
            <CategoryBarChart items={catRows} onSelect={onJumpTransactions} />
          </CardContent>
        </Card>
      </div>

      <div className="divide-y divide-border rounded-[13px] border bg-card md:hidden">
        {catRows.map((c) => (
          <button
            key={c.category}
            type="button"
            onClick={() => onJumpTransactions(c.category)}
            className="flex w-full items-start justify-between gap-[13px] p-[13px] text-left transition-colors hover:bg-muted/40"
          >
            <div className="min-w-0 space-y-[3px]">
              <p className="truncate text-[13px] leading-[21px] font-medium">{c.label}</p>
              <p className="tabular text-[13px] leading-[21px] text-muted-foreground">
                {c.count}x · Avg {fmtIDR(c.count > 0 ? Math.round(c.amount / c.count) : 0)}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="tabular text-[13px] leading-[21px] font-semibold">
                {fmtIDR(c.amount)}
              </p>
              <p className="tabular text-[13px] leading-[21px] text-muted-foreground">
                {c.sharePercent}%
              </p>
            </div>
          </button>
        ))}
      </div>

      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Transactions</TableHead>
              <TableHead className="text-right">Total Spent</TableHead>
              <TableHead className="text-right">Avg per Tx</TableHead>
              <TableHead className="text-right">Share</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {catRows.map((c) => (
              <TableRow
                key={c.category}
                className="cursor-pointer"
                onClick={() => onJumpTransactions(c.category)}
              >
                <TableCell className="font-medium">{c.label}</TableCell>
                <TableCell className="tabular text-right">{c.count}x</TableCell>
                <TableCell className="tabular text-right font-medium">
                  {fmtIDR(c.amount)}
                </TableCell>
                <TableCell className="tabular text-right text-muted-foreground">
                  {fmtIDR(c.count > 0 ? Math.round(c.amount / c.count) : 0)}
                </TableCell>
                <TableCell className="tabular text-right">{c.sharePercent}%</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
