"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { useTheme } from "next-themes"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { APPLE_EASE, APPLE_EXIT_EASE, ChartReveal } from "@/components/MotionPrimitives"
import { useDebouncedHover } from "@/lib/useDebouncedHover"
import { RollingIDR } from "@/components/RollingCurrency"
import { TransactionTypeBadge } from "@/components/TransactionTypeBadge"
import { buildDailySeries } from "@/components/ReportCharts"
import {
  getDashboard,
  getTransactions,
  type DashboardResponse,
  type TransactionsResponse,
} from "@/lib/api"
import { fmtCompact, fmtIDR, formatMonthName } from "@/lib/format"
import { useIsClient } from "@/lib/useClient"
import { cn } from "cn"

type LivePeriod = "today" | "yesterday" | "month"
const PERIODS: { key: LivePeriod; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "month", label: "This Month" },
]
const STORAGE_KEY = "af_live_period"

const PACE_CONFIG = {
  dailySpend: { label: "Daily Spend", color: "var(--chart-1)" },
} satisfies ChartConfig

function isLivePeriod(val: string | null): val is LivePeriod {
  return val === "today" || val === "yesterday" || val === "month"
}

function toLocalYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function getDateWindow(period: LivePeriod, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)

  if (period === "today") {
    const ymd = toLocalYmd(today)
    return {
      query: { from_date: ymd, to_date: ymd },
      monthKey: ymd.slice(0, 7),
      dateLabel: today.toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
      shortLabel: "Today",
    }
  }
  if (period === "yesterday") {
    const ymd = toLocalYmd(yesterday)
    return {
      query: { from_date: ymd, to_date: ymd },
      monthKey: ymd.slice(0, 7),
      dateLabel: yesterday.toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
      }),
      shortLabel: "Yesterday",
    }
  }
  const ym = toLocalYmd(today).slice(0, 7)
  return {
    query: { month: ym },
    monthKey: ym,
    dateLabel: formatMonthName(ym),
    shortLabel: "This Month",
  }
}

export function LiveTvClient() {
  const uid = useId().replace(/:/g, "")
  const router = useRouter()
  const searchParams = useSearchParams()
  const urlPeriod = searchParams.get("period")

  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useIsClient()
  const isDark = mounted && resolvedTheme === "dark"

  const [selectedPeriod, setSelectedPeriod] = useState<LivePeriod | null>(() =>
    isLivePeriod(urlPeriod) ? urlPeriod : null
  )

  const savedPeriod = useMemo<LivePeriod | null>(() => {
    if (!mounted) return null
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return isLivePeriod(saved) ? saved : null
    } catch {
      return null
    }
  }, [mounted])

  const period: LivePeriod = isLivePeriod(urlPeriod)
    ? urlPeriod
    : selectedPeriod ?? savedPeriod ?? "today"

  const periodRef = useRef<LivePeriod>(period)

  const [now, setNow] = useState<Date>(() => new Date())
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null)
  const [txData, setTxData] = useState<TransactionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    periodRef.current = period
    try {
      localStorage.setItem(STORAGE_KEY, period)
    } catch {
      // Ignore storage errors
    }
    if (!isLivePeriod(urlPeriod) && period !== "today") {
      router.replace(`/live?period=${period}`, { scroll: false })
    }
  }, [period, urlPeriod, router])

  const selectPeriod = (next: LivePeriod) => {
    periodRef.current = next
    setSelectedPeriod(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage errors
    }
    router.replace(`/live?period=${next}`, { scroll: false })
  }

  const fetchPeriodData = useCallback(
    async (targetPeriod: LivePeriod, forceFresh = false, silent = false) => {
      try {
        if (!silent) setLoading(true)
        setError(null)
        const win = getDateWindow(targetPeriod, new Date())
        const params = new URLSearchParams()
        if (win.query.from_date) params.set("from_date", win.query.from_date)
        if (win.query.to_date) params.set("to_date", win.query.to_date)
        if (win.query.month) params.set("month", win.query.month)
        params.set("limit", "100")

        const [dash, txs] = await Promise.all([
          getDashboard(win.monthKey, forceFresh),
          getTransactions(params),
        ])

        if (periodRef.current !== targetPeriod) return
        setDashboard(dash)
        setTxData(txs)
      } catch (err) {
        if (periodRef.current !== targetPeriod) return
        setError(err instanceof Error ? err.message : "Failed to load data")
      } finally {
        if (!silent) setLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    const startId = window.setTimeout(() => {
      void fetchPeriodData(period, false, false)
    }, 0)
    return () => window.clearTimeout(startId)
  }, [period, fetchPeriodData])

  // Live clock (every 1s) + silent 1-minute auto-refresh locked to active period
  useEffect(() => {
    const clockId = window.setInterval(() => setNow(new Date()), 1000)
    const syncId = window.setInterval(() => {
      fetchPeriodData(periodRef.current, false, true)
    }, 60_000)
    return () => {
      window.clearInterval(clockId)
      window.clearInterval(syncId)
    }
  }, [fetchPeriodData])

  const win = useMemo(() => getDateWindow(period, now), [period, now])
  const txs = txData?.transactions || []
  const summary = txData?.matchedSummary

  const spent = Number(summary?.countedExpenseTotal || 0)
  const income = Number(summary?.countedIncomeTotal || 0)
  const excluded = Number(summary?.excludedExpenseTotal || 0)
  const net = Number(summary?.netCounted ?? income - spent)
  const netWorth = Number(dashboard?.summary?.netWorth || 0)
  const totalAssets = Number(dashboard?.summary?.totalAssets || netWorth)
  const totalLiabilities = Number(dashboard?.summary?.totalLiabilities || 0)
  const wallets = dashboard?.wallets?.wallets || []
  const expCount = txs.filter((t) => t.type === "expense" && !t.excludedFromReports).length
  const incCount = txs.filter((t) => t.type === "income" && !t.excludedFromReports).length
  const avgExp = expCount > 0 ? Math.round(spent / expCount) : 0
  const saveRate = income > 0 ? Math.round((net / income) * 100) : null
  const {
    hovered: hoveredKpi,
    onEnter: enterKpi,
    onLeave: leaveKpi,
    clearNow: clearKpi,
  } = useDebouncedHover<"spent" | "income" | "net" | "networth">(500)

  // Minimal spending trend curve for the ambient visual chart
  const trendData = useMemo(() => {
    const daily = buildDailySeries(dashboard?.selectedMonthSummary?.transactions || [])
    return period === "month" ? daily : daily.slice(-14)
  }, [dashboard?.selectedMonthSummary?.transactions, period])

  const {
    hovered: hoveredDayIdx,
    onEnter: enterDayIdx,
    onLeave: leaveDayIdx,
  } = useDebouncedHover<number>(500)
  const {
    hovered: hoveredRowKey,
    onEnter: enterRowKey,
    onLeave: leaveRowKey,
  } = useDebouncedHover<string>(500)
  const hoveredDay = hoveredDayIdx !== null ? trendData[hoveredDayIdx] ?? null : null

  const clockStr = mounted
    ? now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "--:--"

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex min-h-screen w-full flex-col justify-between px-[13px] py-[13px] sm:px-[34px] sm:py-[21px] lg:px-[55px] lg:py-[34px]">
        {/* Clean Minimal Top Bar (text only, zero icons) */}
        <header className="flex flex-wrap items-center justify-between gap-[13px]">
          <div className="flex flex-wrap items-center gap-[13px] sm:gap-[21px]">
            <span className="text-[13px] leading-[21px] font-semibold">
              Realtime View
            </span>

            <nav className="flex items-center gap-[13px]" aria-label="Time range">
              {PERIODS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => selectPeriod(p.key)}
                  className={cn(
                    "cursor-pointer pb-[3px] text-[13px] leading-[21px] transition-colors",
                    period === p.key
                      ? "border-b-2 border-foreground font-semibold text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </nav>

            <span className="text-[13px] leading-[21px] text-muted-foreground">
              {win.dateLabel}
            </span>
          </div>

          <div className="flex items-center gap-[21px] text-[13px] leading-[21px]">
            <button
              type="button"
              onClick={() => fetchPeriodData(periodRef.current, true, false)}
              disabled={loading}
              className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
            >
              {loading ? "Syncing" : "Refresh"}
            </button>
            <button
              type="button"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
            >
              {isDark ? "Light" : "Dark"}
            </button>
            <Link
              href="/"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Report
            </Link>
            <span className="tabular text-[21px] leading-[21px] font-bold tracking-tight">
              {clockStr}
            </span>
          </div>
        </header>

        {error && (
          <p className="mt-[13px] text-[13px] leading-[21px] text-destructive">
            {error}
          </p>
        )}

        {/* Giant Open-Canvas KPI Strip (No Card Boxes, Responsive Fibonacci Rolling Numbers) */}
        <section
          className="relative my-[21px] grid gap-[21px] sm:my-[34px] sm:grid-cols-2 sm:gap-[34px] lg:grid-cols-4"
          onMouseLeave={leaveKpi}
        >
          <div
            className={cn(
              "origin-left cursor-default space-y-[8px] transition-all duration-500 ease-out",
              hoveredKpi && hoveredKpi !== "spent" && "scale-[0.98] opacity-20",
              hoveredKpi === "spent" && "z-20 scale-[1.08]"
            )}
            onMouseEnter={() => enterKpi("spent")}
            onClick={() => (hoveredKpi === "spent" ? clearKpi() : enterKpi("spent"))}
          >
            <p className="text-[13px] leading-[21px] text-muted-foreground">
              {win.shortLabel} Spending
            </p>
            <p className="text-[21px] leading-[21px] font-bold tracking-tight text-red-600 sm:text-[34px] sm:leading-[34px] xl:text-[55px] xl:leading-[55px] dark:text-red-400">
              <RollingIDR value={spent} />
            </p>
          </div>

          <div
            className={cn(
              "origin-left cursor-default space-y-[8px] transition-all duration-500 ease-out",
              hoveredKpi && hoveredKpi !== "income" && "scale-[0.98] opacity-20",
              hoveredKpi === "income" && "z-20 scale-[1.08]"
            )}
            onMouseEnter={() => enterKpi("income")}
            onClick={() => (hoveredKpi === "income" ? clearKpi() : enterKpi("income"))}
          >
            <p className="text-[13px] leading-[21px] text-muted-foreground">
              {win.shortLabel} Income
            </p>
            <p className="text-[21px] leading-[21px] font-bold tracking-tight text-emerald-600 sm:text-[34px] sm:leading-[34px] xl:text-[55px] xl:leading-[55px] dark:text-emerald-400">
              <RollingIDR value={income} />
            </p>
          </div>

          <div
            className={cn(
              "origin-left cursor-default space-y-[8px] transition-all duration-500 ease-out",
              hoveredKpi && hoveredKpi !== "net" && "scale-[0.98] opacity-20",
              hoveredKpi === "net" && "z-20 scale-[1.08]"
            )}
            onMouseEnter={() => enterKpi("net")}
            onClick={() => (hoveredKpi === "net" ? clearKpi() : enterKpi("net"))}
          >
            <p className="text-[13px] leading-[21px] text-muted-foreground">
              {win.shortLabel} Net
            </p>
            <p
              className={cn(
                "text-[21px] leading-[21px] font-bold tracking-tight sm:text-[34px] sm:leading-[34px] xl:text-[55px] xl:leading-[55px]",
                net >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-600 dark:text-red-400"
              )}
            >
              <RollingIDR value={net} signed />
            </p>
          </div>

          <div
            className={cn(
              "origin-left cursor-default space-y-[8px] transition-all duration-500 ease-out",
              hoveredKpi && hoveredKpi !== "networth" && "scale-[0.98] opacity-20",
              hoveredKpi === "networth" && "z-20 scale-[1.08]"
            )}
            onMouseEnter={() => enterKpi("networth")}
            onClick={() => (hoveredKpi === "networth" ? clearKpi() : enterKpi("networth"))}
          >
            <p className="text-[13px] leading-[21px] text-muted-foreground">
              Net Worth
            </p>
            <p className="text-[21px] leading-[21px] font-bold tracking-tight sm:text-[34px] sm:leading-[34px] xl:text-[55px] xl:leading-[55px]">
              <RollingIDR value={netWorth} />
            </p>
          </div>
        </section>

        <AnimatePresence mode="wait">
          {hoveredKpi ? (
            <motion.div
              key={`spot-${hoveredKpi}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.42, ease: APPLE_EASE } }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.28, ease: APPLE_EXIT_EASE } }}
              className="pointer-events-none flex flex-1 flex-col justify-center space-y-[13px] py-[21px]"
            >
              <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                {hoveredKpi === "spent"
                  ? `${win.shortLabel} Spending Breakdown`
                  : hoveredKpi === "income"
                  ? `${win.shortLabel} Income Breakdown`
                  : hoveredKpi === "net"
                  ? `${win.shortLabel} Net Cashflow`
                  : "Net Worth Breakdown"}
              </p>
              <p className="tabular text-[21px] leading-[34px] font-bold tracking-tight sm:text-[34px] sm:leading-[44px] lg:text-[55px] lg:leading-[64px]">
                {hoveredKpi === "spent"
                  ? `${expCount} expenses · Avg ${fmtIDR(avgExp)} per transaction`
                  : hoveredKpi === "income"
                  ? `${incCount} deposits recorded${excluded > 0 ? ` · ${fmtIDR(excluded)} excluded separately` : ""}`
                  : hoveredKpi === "net"
                  ? `In ${fmtIDR(income)} − Out ${fmtIDR(spent)} · ${saveRate != null ? `${saveRate}% saved` : "Net result"}`
                  : `Assets ${fmtIDR(totalAssets)}${totalLiabilities > 0 ? ` − Debt ${fmtIDR(totalLiabilities)}` : ""} across ${wallets.length} accounts`}
              </p>
            </motion.div>
          ) : (
            <motion.section
              key="live-grid"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.45, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
              className="grid flex-1 gap-[34px] lg:grid-cols-12"
            >
          {/* Left: Clean Borderless Activity Feed */}
          <div className="space-y-[13px] lg:col-span-7">
            {(() => {
              const activeTx = hoveredRowKey?.startsWith("tx-")
                ? txs.find((t) => `tx-${t.id}` === hoveredRowKey)
                : null
              return (
                <div className="flex min-h-[29px] flex-wrap items-baseline justify-between gap-[8px]">
                  <h2 className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                    {activeTx
                      ? `${activeTx.description || "-"} · ${activeTx.categoryLabel || activeTx.category} · ${activeTx.cardName || "Manual / BCA"}`
                      : `${win.shortLabel} Transactions`}
                  </h2>
                  {activeTx && (
                    <span
                      className={cn(
                        "tabular text-[21px] leading-[26px] font-bold",
                        activeTx.excludedFromReports
                          ? "text-muted-foreground"
                          : activeTx.type === "income"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      )}
                    >
                      {activeTx.type === "income" ? "+" : "-"}
                      <RollingIDR value={activeTx.amount} fast />
                    </span>
                  )}
                </div>
              )
            })()}

            <div className="divide-y divide-border sm:hidden">
              {txs.length === 0 ? (
                <p className="py-[34px] text-center text-[13px] leading-[21px] text-muted-foreground">
                  No transactions for {win.shortLabel.toLowerCase()}.
                </p>
              ) : (
                txs.slice(0, 12).map((tx) => {
                  const isIncome = tx.type === "income"
                  return (
                    <div
                      key={tx.id}
                      className="flex items-start justify-between gap-[13px] py-[13px]"
                    >
                      <div className="min-w-0 space-y-[3px]">
                        <p className="truncate text-[13px] leading-[21px] font-medium">
                          {tx.description || "-"}
                        </p>
                        <p className="truncate text-[13px] leading-[21px] text-muted-foreground">
                          {tx.categoryLabel || tx.category} ·{" "}
                          {tx.cardName || "Manual / BCA"}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "tabular shrink-0 text-[13px] leading-[21px] font-semibold",
                          tx.excludedFromReports
                            ? "text-muted-foreground"
                            : isIncome
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        )}
                      >
                        {isIncome ? "+" : "-"}
                        {fmtIDR(tx.amount)}
                      </span>
                    </div>
                  )
                })
              )}
            </div>

            <div className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Note</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody onMouseLeave={leaveRowKey}>
                {txs.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-[55px] text-center text-muted-foreground"
                    >
                      No transactions for {win.shortLabel.toLowerCase()}.
                    </TableCell>
                  </TableRow>
                ) : (
                  txs.slice(0, 12).map((tx) => {
                    const isIncome = tx.type === "income"
                    const rowKey = `tx-${tx.id}`
                    const isFocused = hoveredRowKey === rowKey
                    const isDimmed =
                      hoveredRowKey?.startsWith("tx-") && hoveredRowKey !== rowKey
                    return (
                      <TableRow
                        key={tx.id}
                        onMouseEnter={() => enterRowKey(rowKey)}
                        className={cn(
                          "transition-all duration-500 ease-out",
                          isDimmed && "opacity-25",
                          isFocused && "bg-muted/35"
                        )}
                      >
                        <TableCell className="font-medium">
                          {tx.description || "-"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {tx.categoryLabel || tx.category}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {tx.cardName || "Manual / BCA"}
                        </TableCell>
                        <TableCell>
                          <TransactionTypeBadge
                            type={tx.type}
                            excluded={tx.excludedFromReports}
                          />
                        </TableCell>
                        <TableCell
                          className={cn(
                            "tabular text-right font-medium",
                            tx.excludedFromReports
                              ? "text-muted-foreground"
                              : isIncome
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          )}
                        >
                          {isIncome ? "+" : "-"}
                          {fmtIDR(tx.amount)}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
            </div>
          </div>

          {/* Right: 1 Minimal Smooth Chart + Clean Account List */}
          <div className="space-y-[34px] lg:col-span-5">
            <div className="space-y-[13px]">
              <div className="flex min-h-[34px] flex-wrap items-baseline justify-between gap-[8px]">
                <h2 className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                  {hoveredDay ? `Day ${hoveredDay.day} (${hoveredDay.date})` : "Spending Pulse"}
                </h2>
                {hoveredDay && (
                  <span className="tabular text-[21px] leading-[26px] font-bold text-foreground">
                    <RollingIDR value={hoveredDay.dailySpend} fast />
                  </span>
                )}
              </div>
              {trendData.length === 0 ? (
                <p className="py-[55px] text-[13px] leading-[21px] text-muted-foreground">
                  No spending curve yet.
                </p>
              ) : (
                <ChartReveal mode="wipe" key={period} className="w-full">
                  <ChartContainer
                    config={PACE_CONFIG}
                    className="aspect-auto h-[233px] w-full"
                  >
                    <AreaChart
                      accessibilityLayer
                      data={trendData}
                      margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
                      onMouseMove={(state) => {
                        const raw = state?.activeTooltipIndex
                        const idx =
                          typeof raw === "number"
                            ? raw
                            : typeof raw === "string"
                            ? Number.parseInt(raw, 10)
                            : -1
                        if (Number.isFinite(idx) && idx >= 0) enterDayIdx(idx)
                        else leaveDayIdx()
                      }}
                      onMouseLeave={leaveDayIdx}
                    >
                      <defs>
                        <linearGradient id={`rtPulse-${uid}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--color-dailySpend)" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="var(--color-dailySpend)" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} />
                      <XAxis
                        dataKey="day"
                        tickLine={false}
                        tickMargin={8}
                        axisLine={false}
                        tick={{ fontSize: 13 }}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={60}
                        tick={{ fontSize: 13 }}
                        tickFormatter={(v) => fmtCompact(Number(v))}
                      />
                      <ChartTooltip
                        cursor={{ stroke: "var(--border)", strokeDasharray: "3 3" }}
                        content={() => null}
                      />
                      <Area
                        type="natural"
                        dataKey="dailySpend"
                        fill={`url(#rtPulse-${uid})`}
                        stroke="var(--color-dailySpend)"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 5 }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ChartContainer>
                </ChartReveal>
              )}
            </div>

            <div className="space-y-[8px]">
              {(() => {
                const activeAcc = hoveredRowKey?.startsWith("w-")
                  ? wallets.find((w) => `w-${w.id}` === hoveredRowKey)
                  : null
                return (
                  <div className="flex min-h-[29px] flex-wrap items-baseline justify-between gap-[8px]">
                    <h2 className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                      {activeAcc ? `${activeAcc.name} · ${activeAcc.transactionCount}x` : "Accounts"}
                    </h2>
                    {activeAcc && (
                      <span
                        className={cn(
                          "tabular text-[21px] leading-[26px] font-bold",
                          activeAcc.balance < 0 && "text-red-600 dark:text-red-400"
                        )}
                      >
                        <RollingIDR value={activeAcc.balance} fast />
                      </span>
                    )}
                  </div>
                )
              })()}
              <div className="divide-y divide-border" onMouseLeave={leaveRowKey}>
                {wallets.map((w) => {
                  const rowKey = `w-${w.id}`
                  const isFocused = hoveredRowKey === rowKey
                  const isDimmed =
                    hoveredRowKey?.startsWith("w-") && hoveredRowKey !== rowKey
                  return (
                    <div
                      key={w.id}
                      onMouseEnter={() => enterRowKey(rowKey)}
                      className={cn(
                        "flex origin-left items-center justify-between py-[8px] text-[13px] leading-[21px] transition-all duration-500 ease-out",
                        isDimmed && "opacity-25",
                        isFocused && "scale-[1.03] font-semibold"
                      )}
                    >
                      <span className="font-medium">{w.name}</span>
                      <span
                        className={cn(
                          "font-medium",
                          w.balance < 0 && "text-red-600 dark:text-red-400"
                        )}
                      >
                        <RollingIDR value={w.balance} />
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
          </motion.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
