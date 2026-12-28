"use client"

import { useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "motion/react"
import { SpotlightGroup, useSpotlightItem } from "@/components/Spotlight"
import { useDebouncedHover } from "@/lib/useDebouncedHover"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { APPLE_EASE, APPLE_EXIT_EASE, PageReveal, StaggerGroup, StaggerItem } from "@/components/MotionPrimitives"
import { NextMonthPlanCard } from "@/components/NextMonthPlanCard"
import { RollingIDR } from "@/components/RollingCurrency"
import { TransactionTypeBadge } from "@/components/TransactionTypeBadge"
import {
  AnnualMonthScatterChart,
  BalanceSheetChart,
  CashflowGrowthLineChart,
  CategoryBarChart,
  CategoryDonutChart,
  DailyCumulativeComboChart,
  MonthlyExpenseScatterChart,
  SpendVsCountComboChart,
  SpendingMixDonutChart,
} from "@/components/ReportCharts"
import type {
  CategoryTopTx,
  DashboardResponse,
  TransactionItem,
  TransactionsResponse,
} from "@/lib/api"
import {
  buildAnnualEvaluation,
  buildCategoryMovers,
  buildExecutiveNotes,
  buildMonthComparison,
  buildMonthlyEvaluation,
  buildSpendingMix,
  CHART_HEALTH_RULES,
  evaluateBalanceSheetHealth,
  extractBudgetStatus,
  type MetricComparison,
  type ReportNote,
} from "@/lib/analysis"
import { fmtIDR, formatMonthName } from "@/lib/format"
import { cn } from "cn"

function SlideHeader({
  eyebrow,
  title,
  meta,
}: {
  eyebrow: string
  title: string
  meta?: string
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-[8px]">
      <div>
        <p className="text-[13px] leading-[21px] font-medium text-muted-foreground">
          {eyebrow}
        </p>
        <h2 className="mt-[3px] text-[21px] leading-[21px] font-bold tracking-tight">
          {title}
        </h2>
      </div>
      {meta && (
        <span className="tabular text-[13px] leading-[21px] text-muted-foreground">
          {meta}
        </span>
      )}
    </div>
  )
}

export function MetricCard({
  label,
  value,
  note,
  detail,
  tone,
  spotlightId,
}: {
  label: string
  value: ReactNode
  note: string
  detail?: ReactNode
  tone?: "positive" | "negative"
  spotlightId?: string
}) {
  const id = spotlightId || label
  const groupItem = useSpotlightItem(id)
  const local = useDebouncedHover<boolean>(500)
  const isHovered = groupItem ? groupItem.isActive : Boolean(local.hovered)
  const isDimmed = groupItem ? groupItem.isDimmed : false
  const showingDetail = Boolean(isHovered && detail)
  const payload = { id, label, value, detail, tone }

  return (
    <Card
      size="sm"
      className={cn(
        "transition-all duration-500 ease-out",
        isDimmed && "scale-[0.98] opacity-25",
        isHovered && "z-10 scale-[1.04] border-foreground/30 shadow-sm",
        detail && "cursor-default"
      )}
      onMouseEnter={() => {
        if (groupItem) groupItem.onEnter(payload)
        else if (detail) local.onEnter(true)
      }}
      onMouseLeave={() => {
        if (groupItem) groupItem.onLeave()
        else local.onLeave()
      }}
      onClick={() => {
        if (!detail) return
        if (groupItem) groupItem.onToggle(payload)
        else if (isHovered) local.clearNow()
        else local.onEnter(true)
      }}
    >
      <CardHeader className="pb-[5px]">
        <CardDescription>{label}</CardDescription>
        <CardTitle
          className={cn(
            "tabular origin-left text-[21px] leading-[21px] font-bold tracking-tight transition-transform duration-500 ease-out",
            isHovered && "scale-[1.06]",
            tone === "positive" && "text-emerald-600 dark:text-emerald-400",
            tone === "negative" && "text-red-600 dark:text-red-400"
          )}
        >
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="min-h-[21px] pt-0 text-[13px] leading-[21px]">
        <AnimatePresence mode="wait">
          <motion.span
            key={showingDetail ? "detail" : "note"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.25, ease: APPLE_EASE } }}
            exit={{ opacity: 0, transition: { duration: 0.18, ease: APPLE_EXIT_EASE } }}
            className={cn(
              "block",
              showingDetail ? "font-medium text-foreground" : "text-muted-foreground"
            )}
          >
            {showingDetail ? detail : note}
          </motion.span>
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}

function NotesList({ notes }: { notes: ReportNote[] }) {
  return (
    <div className="divide-y divide-border">
      {notes.map((n, idx) => (
        <div
          key={n.title}
          className={cn(
            "py-[13px]",
            idx === 0 && "pt-0",
            idx === notes.length - 1 && "pb-0"
          )}
        >
          <p className="text-[13px] leading-[21px] font-semibold text-foreground">
            {n.title}
          </p>
          <p className="mt-[5px] text-[13px] leading-[21px] text-muted-foreground">
            {n.text}
          </p>
        </div>
      ))}
    </div>
  )
}

function ExpandAction({
  slug,
  month,
  tab,
}: {
  slug: string
  month: string
  tab: string
}) {
  const href = `/charts/${slug}?month=${encodeURIComponent(month)}&fromTab=${tab}`
  return (
    <CardAction className="print:hidden">
      <Link href={href} aria-label={`Expand ${slug}`}>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          Analyze
        </Button>
      </Link>
    </CardAction>
  )
}

export function BudgetMonitorCard({ data }: { data: DashboardResponse }) {
  const { period, overall, items } = extractBudgetStatus(data)
  const rows = overall ? [overall, ...items] : items
  const { hovered: hoveredCat, onEnter, onLeave } = useDebouncedHover<string>(500)
  const activeBudget = hoveredCat ? rows.find((r) => r.category === hoveredCat) : null
  const activeSafeDay =
    activeBudget && !activeBudget.overBudget && period.daysLeft > 0
      ? Math.round(activeBudget.remaining / period.daysLeft)
      : 0

  return (
    <Card>
      <CardHeader>
        <AnimatePresence mode="wait">
          {activeBudget ? (
            <motion.div
              key="budget-spot"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.24, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
              className="flex flex-wrap items-baseline justify-between gap-[13px]"
            >
              <div>
                <p className="text-[12px] text-muted-foreground">
                  {activeBudget.label} · {activeBudget.percentUsed}% used
                </p>
                <p
                  className={cn(
                    "tabular text-[21px] leading-[28px] font-bold tracking-tight",
                    activeBudget.overBudget
                      ? "text-red-600 dark:text-red-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  )}
                >
                  {activeBudget.overBudget ? "Over " : "Left "}
                  <RollingIDR value={Math.abs(activeBudget.remaining)} fast />
                </p>
              </div>
              {activeSafeDay > 0 && (
                <span className="tabular text-[16px] font-bold text-foreground">
                  {fmtIDR(activeSafeDay)}/day
                </span>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="budget-head"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.24, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
            >
              <CardTitle>Budget Monitor</CardTitle>
              <CardDescription>
                Month pace: Day {period.daysElapsed} of {period.totalDays} ({period.daysLeft} days left)
              </CardDescription>
            </motion.div>
          )}
        </AnimatePresence>
        <CardAction>
          <span className="tabular text-[13px] leading-[21px] font-medium text-muted-foreground">
            {Math.round(period.percentElapsed)}% elapsed
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-[13px]">
        <div className="h-[8px] w-full overflow-hidden rounded-[5px] bg-muted">
          <div
            className="h-full rounded-[5px] bg-foreground/60"
            style={{ width: `${Math.min(100, Math.max(2, period.percentElapsed))}%` }}
          />
        </div>

        {rows.length === 0 ? (
          <p className="text-[13px] leading-[21px] text-muted-foreground">
            No monthly budgets set in Worthful yet. Set category limits in Worthful to track safe spending allowances here automatically.
          </p>
        ) : (
          <div className="space-y-[13px]" onMouseLeave={onLeave}>
            {rows.map((r) => {
              const barColor = r.overBudget
                ? "bg-red-500"
                : r.percentUsed >= 80
                ? "bg-amber-500"
                : "bg-emerald-500"
              const isFocused = hoveredCat === r.category
              const isDimmed = hoveredCat !== null && hoveredCat !== r.category
              return (
                <div
                  key={r.category}
                  onMouseEnter={() => onEnter(r.category)}
                  className={cn(
                    "origin-left space-y-[5px] transition-all duration-500 ease-out",
                    isDimmed && "opacity-25",
                    isFocused && "scale-[1.03]"
                  )}
                >
                  <div className="flex items-baseline justify-between gap-[8px] text-[13px] leading-[21px]">
                    <span className="font-medium">{r.label}</span>
                    <span className="tabular text-muted-foreground">
                      {fmtIDR(r.spent)} / {fmtIDR(r.limit)} ({r.percentUsed}%)
                    </span>
                  </div>
                  <div className="h-[8px] w-full overflow-hidden rounded-[5px] bg-muted">
                    <div
                      className={cn("h-full rounded-[5px] transition-all duration-500", barColor)}
                      style={{ width: `${Math.min(100, r.percentUsed)}%` }}
                    />
                  </div>
                  <p className="tabular text-[13px] leading-[21px] text-muted-foreground">
                    {r.overBudget
                      ? `Over by ${fmtIDR(Math.abs(r.remaining))}`
                      : `${fmtIDR(r.remaining)} left`}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function SpendingMixCard({
  categories,
  subtitle,
  transactions,
  topByCategory,
}: {
  categories: { category: string; amount: number }[]
  subtitle: string
  transactions?: TransactionItem[]
  topByCategory?: Record<string, CategoryTopTx[]>
}) {
  const buckets = buildSpendingMix(categories)

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Essentials vs Food vs Lifestyle</CardTitle>
        <CardDescription>{subtitle}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0">
        <SpendingMixDonutChart
          buckets={buckets}
          transactions={transactions}
          topByCategory={topByCategory}
        />
      </CardContent>
    </Card>
  )
}

function CategoryMoversCard({ data }: { data: DashboardResponse }) {
  const movers = buildCategoryMovers(data)
  const prevLabel = movers.previousMonth
    ? formatMonthName(movers.previousMonth)
    : "previous month"
  const { hovered: hoveredKey, onEnter, onLeave } = useDebouncedHover<string>(500)
  const activeMover = hoveredKey
    ? [...movers.increases, ...movers.savings].find(
        (m) => `inc-${m.category}` === hoveredKey || `sav-${m.category}` === hoveredKey
      )
    : null

  return (
    <Card>
      <CardHeader>
        <AnimatePresence mode="wait">
          {activeMover ? (
            <motion.div
              key="mover-spot"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.24, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
            >
              <p className="text-[12px] text-muted-foreground">
                {activeMover.label} · {fmtIDR(activeMover.previous)} → {fmtIDR(activeMover.current)}
              </p>
              <p
                className={cn(
                  "tabular text-[21px] leading-[28px] font-bold tracking-tight",
                  activeMover.delta > 0
                    ? "text-red-600 dark:text-red-400"
                    : "text-emerald-600 dark:text-emerald-400"
                )}
              >
                {activeMover.delta > 0 ? "+" : "-"}
                <RollingIDR value={Math.abs(activeMover.delta)} fast />
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="mover-head"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.24, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
            >
              <CardTitle>Biggest Changes vs {prevLabel}</CardTitle>
              <CardDescription>Top increases &amp; savings compared to last month</CardDescription>
            </motion.div>
          )}
        </AnimatePresence>
        <ExpandAction slug="category-movers" month={data.activeMonth} tab="1" />
      </CardHeader>
      <CardContent>
        {!movers.previousMonth ? (
          <p className="text-[13px] leading-[21px] text-muted-foreground">
            No previous month data available to compare.
          </p>
        ) : (
          <div className="grid gap-[21px] sm:grid-cols-2" onMouseLeave={onLeave}>
            <div className="space-y-[8px]">
              <p className="text-[13px] leading-[21px] font-semibold">Top Increases</p>
              {movers.increases.length === 0 ? (
                <p className="text-[13px] leading-[21px] text-muted-foreground">
                  No category increases this month.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {movers.increases.map((m) => {
                    const key = `inc-${m.category}`
                    const isFocused = hoveredKey === key
                    const isDimmed = hoveredKey !== null && hoveredKey !== key
                    return (
                      <div
                        key={m.category}
                        onMouseEnter={() => onEnter(key)}
                        className={cn(
                          "flex origin-left items-baseline justify-between gap-[8px] py-[8px] text-[13px] leading-[21px] transition-all duration-500 ease-out",
                          isDimmed && "opacity-25",
                          isFocused && "scale-[1.03] font-semibold"
                        )}
                      >
                        <span className="truncate font-medium">{m.label}</span>
                        <span className="tabular shrink-0 font-semibold text-red-600 dark:text-red-400">
                          +{fmtIDR(m.delta)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="space-y-[8px]">
              <p className="text-[13px] leading-[21px] font-semibold">Top Savings</p>
              {movers.savings.length === 0 ? (
                <p className="text-[13px] leading-[21px] text-muted-foreground">
                  No category decreases this month.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {movers.savings.map((m) => {
                    const key = `sav-${m.category}`
                    const isFocused = hoveredKey === key
                    const isDimmed = hoveredKey !== null && hoveredKey !== key
                    return (
                      <div
                        key={m.category}
                        onMouseEnter={() => onEnter(key)}
                        className={cn(
                          "flex origin-left items-baseline justify-between gap-[8px] py-[8px] text-[13px] leading-[21px] transition-all duration-500 ease-out",
                          isDimmed && "opacity-25",
                          isFocused && "scale-[1.03] font-semibold"
                        )}
                      >
                        <span className="truncate font-medium">{m.label}</span>
                        <span className="tabular shrink-0 font-semibold text-emerald-600 dark:text-emerald-400">
                          -{fmtIDR(Math.abs(m.delta))}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function formatDeltaHint(m: MetricComparison, prevLabel: string): string {
  if (m.verdict === "No prior month") return prevLabel
  const sign = m.delta > 0 ? "+" : m.delta < 0 ? "-" : ""
  if (m.percentChange !== null) {
    return `${sign}${Math.abs(m.percentChange)}% vs ${prevLabel} · ${m.verdict}`
  }
  return `${sign}${fmtIDR(Math.abs(m.delta))} vs ${prevLabel} · ${m.verdict}`
}

export function ChartHealthNote({
  rule,
  status,
  badge,
}: {
  rule: string
  status?: "healthy" | "watch" | "alert"
  badge?: string
}) {
  return (
    <div className="mt-[13px] flex flex-wrap items-center justify-between gap-[8px] border-t border-border/60 pt-[13px] text-[13px] leading-[21px]">
      <span className="text-muted-foreground">{rule}</span>
      {badge && (
        <span
          className={cn(
            "shrink-0 font-semibold",
            status === "healthy" && "text-emerald-600 dark:text-emerald-400",
            status === "watch" && "text-amber-600 dark:text-amber-400",
            status === "alert" && "text-red-600 dark:text-red-400"
          )}
        >
          {badge}
        </span>
      )}
    </div>
  )
}

function MonthVerdictCard({ data }: { data: DashboardResponse }) {
  const cmp = buildMonthComparison(data)
  const prevName = cmp.previousMonth ? formatMonthName(cmp.previousMonth) : "Last Month"
  const currName = formatMonthName(data.activeMonth)
  const { hovered: hoveredKey, onEnter, onLeave } = useDebouncedHover<string>(500)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Performance vs {prevName}</CardTitle>
        <CardDescription>
          Side-by-side comparison to see whether this month improved
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Metric</TableHead>
              <TableHead className="hidden text-right sm:table-cell">{prevName}</TableHead>
              <TableHead className="text-right">{currName}</TableHead>
              <TableHead className="text-right">Change</TableHead>
              <TableHead className="text-right">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody onMouseLeave={onLeave}>
            {cmp.rows.map((r) => {
              const isRate = r.key === "savingRate"
              const sign = r.delta > 0 ? "+" : r.delta < 0 ? "-" : ""
              const changeLabel = isRate
                ? `${sign}${Math.abs(r.delta)} pts`
                : r.percentChange !== null
                ? `${sign}${Math.abs(r.percentChange)}%`
                : `${sign}${fmtIDR(Math.abs(r.delta))}`
              const isFocused = hoveredKey === r.key
              const isDimmed = hoveredKey !== null && hoveredKey !== r.key

              return (
                <TableRow
                  key={r.key}
                  onMouseEnter={() => onEnter(r.key)}
                  className={cn(
                    "transition-all duration-500 ease-out",
                    isDimmed && "opacity-25",
                    isFocused && "bg-muted/35 font-semibold"
                  )}
                >
                  <TableCell className="font-medium">{r.label}</TableCell>
                  <TableCell className="tabular hidden text-right text-muted-foreground sm:table-cell">
                    {isRate ? `${r.previous}%` : fmtIDR(r.previous)}
                  </TableCell>
                  <TableCell className="tabular text-right font-medium">
                    {isRate ? `${r.current}%` : fmtIDR(r.current)}
                  </TableCell>
                  <TableCell className="tabular text-right text-muted-foreground">
                    {changeLabel}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-semibold",
                      r.better === true && "text-emerald-600 dark:text-emerald-400",
                      r.better === false && "text-red-600 dark:text-red-400",
                      r.better === null && "text-muted-foreground"
                    )}
                  >
                    {r.verdict}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

export function ExecutiveSlide({
  data,
  onSelectCategory,
}: {
  data: DashboardResponse
  onSelectCategory?: (categoryKey: string) => void
}) {
  const mEval = buildMonthlyEvaluation(data)
  const cmp = buildMonthComparison(data)
  const prevShort = cmp.previousMonth ? formatMonthName(cmp.previousMonth).slice(0, 3) : "prev"
  const notes = buildExecutiveNotes(data)
  const wallets = data.wallets.wallets || []
  const balanceHealth = evaluateBalanceSheetHealth(data)
  const recent6 = [...(data.monthlyBreakdowns || [])]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6)
  const monthCats = (data.selectedBreakdown.categories || []).map((c) => ({
    category: c.category,
    label: c.categoryLabel || c.category,
    amount: Number(c.amount || 0),
    sharePercent: Number(c.sharePercent || 0),
  }))
  const topCat = monthCats[0]
  const { hovered: hoveredWalletId, onEnter: enterWallet, onLeave: leaveWallet } =
    useDebouncedHover<string>(500)

  const activeWallet = hoveredWalletId
    ? wallets.find((w) => w.id === hoveredWalletId)
    : null
  const activeWalletShare =
    activeWallet && balanceHealth.assets > 0 && activeWallet.balance > 0
      ? ((activeWallet.balance / balanceHealth.assets) * 100).toFixed(1)
      : null

  return (
    <PageReveal className="space-y-[21px]">
      <SlideHeader
        eyebrow="Overview"
        title={`${formatMonthName(data.activeMonth)} Snapshot`}
        meta={`As of ${data.summary.asOfDate || "-"}`}
      />

      <SpotlightGroup showBanner>
        <StaggerGroup className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <MetricCard
              label="Net Worth"
              value={<RollingIDR value={data.summary.netWorth} />}
              note="All accounts combined"
              detail={`Assets ${fmtIDR(balanceHealth.assets)} − Debt ${fmtIDR(balanceHealth.liabilities)}`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Money In"
              value={<RollingIDR value={mEval.income} />}
              note={formatDeltaHint(cmp.byKey.income, prevShort)}
              detail={`Prev ${prevShort}: ${fmtIDR(cmp.byKey.income.previous)}`}
              tone="positive"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Money Out"
              value={<RollingIDR value={mEval.spending} />}
              note={formatDeltaHint(cmp.byKey.spending, prevShort)}
              detail={`Avg ${fmtIDR(mEval.dailyAvg)}/day · Excl ${fmtIDR(mEval.excluded)}`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Net Balance"
              value={<RollingIDR value={mEval.net} />}
              note={formatDeltaHint(cmp.byKey.net, prevShort)}
              detail={`In ${fmtIDR(mEval.income)} − Out ${fmtIDR(mEval.spending)}`}
              tone={mEval.net >= 0 ? "positive" : "negative"}
            />
          </StaggerItem>
        </StaggerGroup>
      </SpotlightGroup>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Cashflow Growth (6 Months)</CardTitle>
            <CardDescription>
              Income &amp; spending curves (left) vs cumulative net growth (right)
            </CardDescription>
            <ExpandAction slug="cashflow-growth" month={data.activeMonth} tab="0" />
          </CardHeader>
          <CardContent>
            <CashflowGrowthLineChart months={recent6} />
            <ChartHealthNote
              rule={CHART_HEALTH_RULES.cashflowGrowth}
              status={cmp.cashflowHealth.status}
              badge={cmp.cashflowHealth.label}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Spending vs Activity (6 Months)</CardTitle>
            <CardDescription>
              Monthly spend bars (left) vs transactions line (right)
            </CardDescription>
            <ExpandAction slug="spend-vs-activity" month={data.activeMonth} tab="0" />
          </CardHeader>
          <CardContent>
            <SpendVsCountComboChart
              months={recent6}
              activeMonth={data.activeMonth}
            />
            <ChartHealthNote rule={CHART_HEALTH_RULES.spendVsActivity} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Balance Sheet (Neraca)</CardTitle>
            <CardDescription>
              Assets vs liabilities and balance across every account
            </CardDescription>
            <ExpandAction slug="balance-sheet" month={data.activeMonth} tab="0" />
          </CardHeader>
          <CardContent className="min-w-0">
            <BalanceSheetChart
              wallets={wallets}
              assets={balanceHealth.assets}
              liabilities={balanceHealth.liabilities}
              netWorth={balanceHealth.netWorth}
            />
            <ChartHealthNote
              rule={balanceHealth.rule}
              status={balanceHealth.status}
              badge={balanceHealth.badge}
            />
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Spending Breakdown (Donut)</CardTitle>
            <CardDescription>
              Where {formatMonthName(data.activeMonth)} spending went by category
            </CardDescription>
            <ExpandAction slug="monthly-categories" month={data.activeMonth} tab="0" />
          </CardHeader>
          <CardContent className="min-w-0">
            <CategoryDonutChart
              items={monthCats}
              centerLabel={formatMonthName(data.activeMonth).slice(0, 3)}
              transactions={data.selectedMonthSummary.transactions}
              onSelect={onSelectCategory}
            />
            <ChartHealthNote
              rule={CHART_HEALTH_RULES.categoryDonut}
              status={topCat && topCat.sharePercent > 45 ? "watch" : "healthy"}
              badge={
                topCat && topCat.sharePercent > 45
                  ? `Watch · ${topCat.label} ${topCat.sharePercent}%`
                  : "Balanced Category Mix"
              }
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Key Takeaways</CardTitle>
            <CardDescription>Auto-summary from live Worthful records</CardDescription>
          </CardHeader>
          <CardContent>
            <NotesList notes={notes} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <AnimatePresence mode="wait">
              {activeWallet ? (
                <motion.div
                  key="wallet-spot"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.24, ease: APPLE_EASE } }}
                  exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
                >
                  <p className="text-[12px] text-muted-foreground">
                    {activeWallet.name} · {activeWallet.transactionCount}x
                    {activeWalletShare ? ` · ${activeWalletShare}% of assets` : ""}
                  </p>
                  <p
                    className={cn(
                      "tabular text-[21px] leading-[28px] font-bold tracking-tight",
                      activeWallet.balance < 0 && "text-red-600 dark:text-red-400"
                    )}
                  >
                    <RollingIDR value={activeWallet.balance} fast />
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="wallet-head"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.24, ease: APPLE_EASE } }}
                  exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
                >
                  <CardTitle>Account Balances</CardTitle>
                  <CardDescription>Current balance per account</CardDescription>
                </motion.div>
              )}
            </AnimatePresence>
            <CardAction>
              <span className="tabular text-[13px] leading-[21px] font-semibold">
                {fmtIDR(data.wallets.summary?.totalLiquidCash)}
              </span>
            </CardAction>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody onMouseLeave={leaveWallet}>
                {wallets.map((w) => {
                  const isFocused = hoveredWalletId === w.id
                  const isDimmed = hoveredWalletId !== null && hoveredWalletId !== w.id
                  return (
                    <TableRow
                      key={w.id}
                      onMouseEnter={() => enterWallet(w.id)}
                      className={cn(
                        "transition-all duration-500 ease-out",
                        isDimmed && "opacity-25",
                        isFocused && "bg-muted/35 font-semibold"
                      )}
                    >
                      <TableCell className="font-medium">{w.name}</TableCell>
                      <TableCell
                        className={cn(
                          "tabular text-right font-medium",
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
          </CardContent>
        </Card>
      </div>
    </PageReveal>
  )
}

export function MonthlySlide({
  data,
  onSelectCategory,
}: {
  data: DashboardResponse
  onSelectCategory: (categoryKey: string) => void
}) {
  const mEval = buildMonthlyEvaluation(data)
  const cmp = buildMonthComparison(data)
  const prevShort = cmp.previousMonth ? formatMonthName(cmp.previousMonth).slice(0, 3) : "prev"
  const breakdown = data.selectedBreakdown
  const monthTxs = data.selectedMonthSummary.transactions || []

  const catChartData = (breakdown.categories || []).slice(0, 8).map((c) => ({
    category: c.category,
    label: c.categoryLabel || c.category,
    amount: Number(c.amount || 0),
    sharePercent: Number(c.sharePercent || 0),
  }))

  return (
    <PageReveal className="space-y-[21px]">
      <SlideHeader
        eyebrow="Monthly Review"
        title={`${formatMonthName(data.activeMonth)} Review`}
        meta={`${breakdown.transactionCount || 0} expense records`}
      />

      <SpotlightGroup showBanner>
        <StaggerGroup className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <MetricCard
              label="Total Spent"
              value={<RollingIDR value={mEval.spending} />}
              note={formatDeltaHint(cmp.byKey.spending, prevShort)}
              detail={`Prev ${prevShort}: ${fmtIDR(cmp.byKey.spending.previous)} · ${breakdown.transactionCount || 0}x`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Money In"
              value={<RollingIDR value={mEval.income} />}
              note={formatDeltaHint(cmp.byKey.income, prevShort)}
              detail={`Net after expenses: ${fmtIDR(mEval.net)}`}
              tone="positive"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Daily Average"
              value={<RollingIDR value={mEval.dailyAvg} />}
              note="Estimated spend per day"
              detail={`Total ${fmtIDR(mEval.spending)} across ${breakdown.transactionCount || 0} purchases`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Saving Rate"
              value={`${cmp.byKey.savingRate.current}%`}
              note={`Prev: ${cmp.byKey.savingRate.previous}% · ${cmp.byKey.savingRate.verdict}`}
              detail={`Target benchmark: 20%+ of income saved`}
              tone={
                cmp.byKey.savingRate.current >= 20
                  ? "positive"
                  : cmp.byKey.savingRate.current < 0
                  ? "negative"
                  : undefined
              }
            />
          </StaggerItem>
        </StaggerGroup>
      </SpotlightGroup>

      <MonthVerdictCard data={data} />

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Daily Pace &amp; Cumulative Spend</CardTitle>
            <CardDescription>
              Daily spending bars (left) vs running monthly total line (right)
            </CardDescription>
            <ExpandAction slug="daily-pace" month={data.activeMonth} tab="1" />
          </CardHeader>
          <CardContent>
            <DailyCumulativeComboChart transactions={monthTxs} />
            <ChartHealthNote rule={CHART_HEALTH_RULES.dailyPace} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Expense Scatter (Day vs Amount)</CardTitle>
            <CardDescription>
              Each dot is one expense, click Analyze to inspect outlier items
            </CardDescription>
            <ExpandAction slug="expense-scatter" month={data.activeMonth} tab="1" />
          </CardHeader>
          <CardContent>
            <MonthlyExpenseScatterChart transactions={monthTxs} />
            <ChartHealthNote rule={CHART_HEALTH_RULES.expenseScatter} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Where Did the Money Go?</CardTitle>
            <CardDescription>Click any bar to view its transactions</CardDescription>
            <ExpandAction slug="monthly-categories" month={data.activeMonth} tab="1" />
          </CardHeader>
          <CardContent>
            <CategoryBarChart items={catChartData} onSelect={onSelectCategory} />
          </CardContent>
        </Card>

        <CategoryMoversCard data={data} />
      </div>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <SpendingMixCard
          categories={breakdown.categories || []}
          subtitle={`Fixed bills vs daily food vs flexible lifestyle in ${formatMonthName(data.activeMonth)}`}
          transactions={monthTxs}
        />
        <BudgetMonitorCard data={data} />
      </div>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Takeaways</CardTitle>
            <CardDescription>Month-over-month comparison &amp; main focus</CardDescription>
          </CardHeader>
          <CardContent>
            <NotesList notes={mEval.notes} />
          </CardContent>
        </Card>

        <NextMonthPlanCard month={data.activeMonth} />
      </div>
    </PageReveal>
  )
}

export function AnnualSlide({
  data,
  onSelectMonth,
}: {
  data: DashboardResponse
  onSelectMonth: (month: string) => void
}) {
  const annual = buildAnnualEvaluation(data)

  const topCatData = annual.topCategories.slice(0, 5).map((c) => ({
    category: c.category,
    label: c.categoryLabel,
    amount: Number(c.amount || 0),
    sharePercent: Number(c.sharePercent || 0),
  }))

  return (
    <PageReveal className="space-y-[21px]">
      <SlideHeader
        eyebrow="Annual Review"
        title={`${data.activeYear} Full Year`}
        meta={`${annual.totalTx} transactions total`}
      />

      <SpotlightGroup showBanner>
        <StaggerGroup className="grid gap-[13px] sm:grid-cols-2 lg:grid-cols-4">
          <StaggerItem>
            <MetricCard
              label={`Income (${data.activeYear})`}
              value={<RollingIDR value={annual.income} />}
              note="Total income for the year"
              detail={`Avg ${fmtIDR(Math.round(annual.income / Math.max(1, annual.months.length)))} / month`}
              tone="positive"
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label={`Spending (${data.activeYear})`}
              value={<RollingIDR value={annual.spending} />}
              note="Total living expenses"
              detail={`Avg ${fmtIDR(annual.avgMonthly)} / active month`}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label={`Net Balance (${data.activeYear})`}
              value={<RollingIDR value={annual.net} />}
              note={annual.net >= 0 ? "Annual surplus" : "Annual deficit"}
              detail={`In ${fmtIDR(annual.income)} − Out ${fmtIDR(annual.spending)}`}
              tone={annual.net >= 0 ? "positive" : "negative"}
            />
          </StaggerItem>
          <StaggerItem>
            <MetricCard
              label="Excluded Funds"
              value={<RollingIDR value={annual.excluded} />}
              note="Kept out of spending totals"
              detail="Capital & loans kept separate"
            />
          </StaggerItem>
        </StaggerGroup>
      </SpotlightGroup>

      <Card>
        <CardHeader>
          <CardTitle>Full-Year Growth ({data.activeYear})</CardTitle>
          <CardDescription>
            Income &amp; spending curves (left) vs cumulative net growth (right)
          </CardDescription>
          <ExpandAction slug="annual-growth" month={data.activeMonth} tab="2" />
        </CardHeader>
        <CardContent>
          <CashflowGrowthLineChart months={annual.months} />
          <ChartHealthNote
            rule={CHART_HEALTH_RULES.cashflowGrowth}
            status={annual.net >= 0 ? "healthy" : "alert"}
            badge={
              annual.net >= 0
                ? "Healthy · Full-Year Surplus"
                : "Needs Attention · Annual Deficit"
            }
          />
        </CardContent>
      </Card>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Spend vs Activity</CardTitle>
            <CardDescription>
              Click any bar to inspect that month (left: spend, right: transactions)
            </CardDescription>
            <ExpandAction
              slug="annual-spend-vs-activity"
              month={data.activeMonth}
              tab="2"
            />
          </CardHeader>
          <CardContent>
            <SpendVsCountComboChart
              months={annual.months}
              activeMonth={data.activeMonth}
              onSelectMonth={onSelectMonth}
            />
            <ChartHealthNote rule={CHART_HEALTH_RULES.spendVsActivity} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Scatter (Count vs Spend)</CardTitle>
            <CardDescription>
              Compare transaction frequency against total monthly spending
            </CardDescription>
            <ExpandAction slug="annual-scatter" month={data.activeMonth} tab="2" />
          </CardHeader>
          <CardContent>
            <AnnualMonthScatterChart months={annual.months} />
            <ChartHealthNote rule={CHART_HEALTH_RULES.annualScatter} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-[21px] lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top 5 Spending Categories</CardTitle>
            <CardDescription>Total spend across {data.activeYear}</CardDescription>
            <ExpandAction slug="top-categories" month={data.activeMonth} tab="2" />
          </CardHeader>
          <CardContent>
            <CategoryBarChart items={topCatData} />
          </CardContent>
        </Card>

        <SpendingMixCard
          categories={annual.topCategories}
          subtitle={`Annual split between bills, food, and lifestyle in ${data.activeYear}`}
          topByCategory={data.annualTopByCategory}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Year-End Takeaways</CardTitle>
          <CardDescription>Key highlights from the full year</CardDescription>
        </CardHeader>
        <CardContent>
          <NotesList notes={annual.notes} />
        </CardContent>
      </Card>
    </PageReveal>
  )
}

export interface LedgerFilters {
  q: string
  category: string
  wallet: string
  type: string
  includeExcluded: boolean
  allMonths: boolean
}

type SortKey = "date" | "description" | "category" | "account" | "type" | "amount"

function SortHeaderButton({
  label,
  column,
  activeKey,
  dir,
  align = "left",
  onSort,
}: {
  label: string
  column: SortKey
  activeKey: SortKey
  dir: "asc" | "desc"
  align?: "left" | "right"
  onSort: (col: SortKey) => void
}) {
  const active = activeKey === column
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown

  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className={cn(
        "inline-flex w-full items-center gap-[5px] text-[13px] leading-[21px] font-medium transition-colors hover:text-foreground",
        align === "right" ? "justify-end" : "justify-start",
        active ? "text-foreground" : "text-muted-foreground"
      )}
    >
      <span>{label}</span>
      <Icon className="size-[13px] shrink-0" />
    </button>
  )
}

export function LedgerSlide({
  data,
  txData,
  filters,
  isFullscreen,
  onFilterChange,
  onResetFilters,
  onSelectTransaction,
}: {
  data: DashboardResponse
  txData: TransactionsResponse | null
  filters: LedgerFilters
  isFullscreen: boolean
  onFilterChange: (patch: Partial<LedgerFilters>) => void
  onResetFilters: () => void
  onSelectTransaction?: (tx: TransactionItem) => void
}) {
  const [sortKey, setSortKey] = useState<SortKey>("date")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")

  const cats = [
    ...(data.context.categories?.expense || []),
    ...(data.context.categories?.income || []),
  ]
  const wallets = data.context.walletsAndCards || []
  const summary = txData?.matchedSummary

  const hasFilter =
    filters.q ||
    filters.category ||
    filters.wallet ||
    filters.type ||
    filters.includeExcluded ||
    filters.allMonths

  const typeSelectVal = filters.includeExcluded
    ? "WITH_EXCLUDED"
    : filters.type || "ALL"

  const handleSort = (col: SortKey) => {
    if (sortKey === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(col)
      setSortDir(col === "date" || col === "amount" ? "desc" : "asc")
    }
  }

  const txs = useMemo(() => {
    const list = [...(txData?.transactions || [])]
    const mult = sortDir === "asc" ? 1 : -1
    return list.sort((a, b) => {
      if (sortKey === "amount") {
        const av = a.type === "income" ? Number(a.amount) : -Number(a.amount)
        const bv = b.type === "income" ? Number(b.amount) : -Number(b.amount)
        return (av - bv) * mult
      }
      if (sortKey === "description") {
        return (a.description || "").localeCompare(b.description || "") * mult
      }
      if (sortKey === "category") {
        return (
          (a.categoryLabel || a.category).localeCompare(b.categoryLabel || b.category) *
          mult
        )
      }
      if (sortKey === "account") {
        return (
          (a.cardName || "Manual / BCA").localeCompare(b.cardName || "Manual / BCA") *
          mult
        )
      }
      if (sortKey === "type") {
        return a.type.localeCompare(b.type) * mult
      }
      return a.date.localeCompare(b.date) * mult
    })
  }, [txData?.transactions, sortKey, sortDir])

  return (
    <PageReveal className="space-y-[13px]">
      <SlideHeader
        eyebrow="Full Records"
        title="Transaction History"
        meta={
          summary
            ? `Out ${fmtIDR(summary.countedExpenseTotal)} · In ${fmtIDR(summary.countedIncomeTotal)}`
            : undefined
        }
      />

      {!isFullscreen && (
        <div className="grid grid-cols-2 gap-[8px] md:hidden print:hidden">
          <Input
            type="search"
            value={filters.q}
            onChange={(e) => onFilterChange({ q: e.target.value })}
            placeholder="Filter note..."
            className="col-span-2"
          />
          <NativeSelect
            aria-label="Mobile month scope"
            wrapperClassName="w-full"
            value={filters.allMonths ? "ALL" : "MONTH"}
            onChange={(e) => onFilterChange({ allMonths: e.target.value === "ALL" })}
          >
            <option value="MONTH">{formatMonthName(data.activeMonth)}</option>
            <option value="ALL">All Months</option>
          </NativeSelect>
          <NativeSelect
            aria-label="Mobile sort"
            wrapperClassName="w-full"
            value={`${sortKey}:${sortDir}`}
            onChange={(e) => {
              const [k, d] = e.target.value.split(":") as [SortKey, "asc" | "desc"]
              setSortKey(k)
              setSortDir(d)
            }}
          >
            <option value="date:desc">Newest First</option>
            <option value="date:asc">Oldest First</option>
            <option value="amount:desc">Highest Amount</option>
            <option value="amount:asc">Lowest Amount</option>
          </NativeSelect>
          <NativeSelect
            aria-label="Mobile category"
            wrapperClassName="w-full"
            value={filters.category || "ALL"}
            onChange={(e) =>
              onFilterChange({ category: e.target.value === "ALL" ? "" : e.target.value })
            }
          >
            <option value="ALL">All Categories</option>
            {cats.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Mobile account"
            wrapperClassName="w-full"
            value={filters.wallet || "ALL"}
            onChange={(e) =>
              onFilterChange({ wallet: e.target.value === "ALL" ? "" : e.target.value })
            }
          >
            <option value="ALL">All Accounts</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.name}>
                {w.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Mobile type"
            wrapperClassName={hasFilter ? "w-full" : "col-span-2 w-full"}
            value={typeSelectVal}
            onChange={(e) => {
              const v = e.target.value
              if (v === "WITH_EXCLUDED") {
                onFilterChange({ type: "", includeExcluded: true })
              } else {
                onFilterChange({
                  type: v === "ALL" ? "" : v,
                  includeExcluded: false,
                })
              }
            }}
          >
            <option value="ALL">In &amp; Out</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="WITH_EXCLUDED">All (+Excluded)</option>
          </NativeSelect>
          {hasFilter && (
            <Button variant="outline" size="sm" onClick={onResetFilters}>
              Reset
            </Button>
          )}
        </div>
      )}

      {/* Mobile Compact Transaction List */}
      <div className="divide-y divide-border md:hidden">
        {txs.length === 0 ? (
          <p className="py-[34px] text-center text-[13px] leading-[21px] text-muted-foreground">
            No matching transactions.
          </p>
        ) : (
          txs.map((tx) => {
            const isIncome = tx.type === "income"
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onSelectTransaction?.(tx)}
                className="flex w-full items-start justify-between gap-[13px] py-[13px] text-left transition-colors hover:bg-muted/40"
              >
                <div className="min-w-0 space-y-[3px]">
                  <p className="truncate text-[13px] leading-[21px] font-medium">
                    {tx.description || "-"}
                  </p>
                  <p className="tabular truncate text-[13px] leading-[21px] text-muted-foreground">
                    {tx.date} · {tx.categoryLabel || tx.category} ·{" "}
                    {tx.cardName || "Manual / BCA"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-[5px]">
                  <span
                    className={cn(
                      "tabular text-[13px] leading-[21px] font-semibold",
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
                  <TransactionTypeBadge
                    type={tx.type}
                    excluded={tx.excludedFromReports}
                  />
                </div>
              </button>
            )
          })
        )}
      </div>

      {/* Desktop Sortable & Inline-Filter Table */}
      <div className="hidden md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>
              <SortHeaderButton
                label="Date"
                column="date"
                activeKey={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
            </TableHead>
            <TableHead>
              <SortHeaderButton
                label="Note"
                column="description"
                activeKey={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
            </TableHead>
            <TableHead>
              <SortHeaderButton
                label="Category"
                column="category"
                activeKey={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
            </TableHead>
            <TableHead>
              <SortHeaderButton
                label="Account"
                column="account"
                activeKey={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
            </TableHead>
            <TableHead>
              <SortHeaderButton
                label="Type"
                column="type"
                activeKey={sortKey}
                dir={sortDir}
                onSort={handleSort}
              />
            </TableHead>
            <TableHead className="text-right">
              <SortHeaderButton
                label="Amount"
                column="amount"
                activeKey={sortKey}
                dir={sortDir}
                align="right"
                onSort={handleSort}
              />
            </TableHead>
          </TableRow>

          {!isFullscreen && (
            <TableRow className="hover:bg-transparent print:hidden">
              <TableHead className="py-[5px]">
                <NativeSelect
                  variant="ghost"
                  aria-label="Filter month scope"
                  wrapperClassName="w-auto max-w-[144px]"
                  value={filters.allMonths ? "ALL" : "MONTH"}
                  onChange={(e) => onFilterChange({ allMonths: e.target.value === "ALL" })}
                >
                  <option value="MONTH">{formatMonthName(data.activeMonth)}</option>
                  <option value="ALL">All Months</option>
                </NativeSelect>
              </TableHead>

              <TableHead className="py-[5px]">
                <Input
                  type="search"
                  value={filters.q}
                  onChange={(e) => onFilterChange({ q: e.target.value })}
                  placeholder="Filter note..."
                  className="min-w-[144px] border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
                />
              </TableHead>

              <TableHead className="py-[5px]">
                <NativeSelect
                  variant="ghost"
                  aria-label="Filter category"
                  wrapperClassName="w-auto max-w-[144px]"
                  value={filters.category || "ALL"}
                  onChange={(e) =>
                    onFilterChange({ category: e.target.value === "ALL" ? "" : e.target.value })
                  }
                >
                  <option value="ALL">All</option>
                  {cats.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </TableHead>

              <TableHead className="py-[5px]">
                <NativeSelect
                  variant="ghost"
                  aria-label="Filter account"
                  wrapperClassName="w-auto max-w-[144px]"
                  value={filters.wallet || "ALL"}
                  onChange={(e) =>
                    onFilterChange({ wallet: e.target.value === "ALL" ? "" : e.target.value })
                  }
                >
                  <option value="ALL">All</option>
                  {wallets.map((w) => (
                    <option key={w.id} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </NativeSelect>
              </TableHead>

              <TableHead className="py-[5px]">
                <NativeSelect
                  variant="ghost"
                  aria-label="Filter type"
                  wrapperClassName="w-auto max-w-[144px]"
                  value={typeSelectVal}
                  onChange={(e) => {
                    const v = e.target.value
                    if (v === "WITH_EXCLUDED") {
                      onFilterChange({ type: "", includeExcluded: true })
                    } else {
                      onFilterChange({
                        type: v === "ALL" ? "" : v,
                        includeExcluded: false,
                      })
                    }
                  }}
                >
                  <option value="ALL">In &amp; Out</option>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                  <option value="WITH_EXCLUDED">All (+Excluded)</option>
                </NativeSelect>
              </TableHead>

              <TableHead className="py-[5px] text-right">
                {hasFilter && (
                  <Button variant="ghost" size="sm" onClick={onResetFilters}>
                    Reset
                  </Button>
                )}
              </TableHead>
            </TableRow>
          )}
        </TableHeader>
        <TableBody>
          {txs.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={6}
                className="py-[34px] text-center text-muted-foreground"
              >
                No matching transactions.
              </TableCell>
            </TableRow>
          ) : (
            txs.map((tx) => {
              const isIncome = tx.type === "income"
              return (
                <TableRow
                  key={tx.id}
                  onClick={() => onSelectTransaction?.(tx)}
                  className={cn(onSelectTransaction && "cursor-pointer")}
                >
                  <TableCell className="tabular text-muted-foreground">
                    {tx.date}
                  </TableCell>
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

      {txData && (
        <p className="text-[13px] leading-[21px] text-muted-foreground">
          Showing {txData.returned} of {txData.totalMatched} records (live from Worthful).
        </p>
      )}
    </PageReveal>
  )
}
