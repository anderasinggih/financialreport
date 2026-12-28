"use client"

import { useId, useMemo } from "react"
import { AnimatePresence, motion } from "motion/react"
import { useDebouncedHover } from "@/lib/useDebouncedHover"
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Label,
  LabelList,
  Pie,
  PieChart,
  ReferenceDot,
  ReferenceLine,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
  type MouseHandlerDataParam,
} from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart"
import { APPLE_EASE, APPLE_EXIT_EASE, ChartReveal } from "@/components/MotionPrimitives"
import { RollingIDR } from "@/components/RollingCurrency"
import type { CategoryTopTx, MonthlyBreakdown, TransactionItem } from "@/lib/api"
import { getSpendingBucketId } from "@/lib/analysis"
import { fmtCompact, fmtIDR, formatMonthName } from "@/lib/format"
import { cn } from "cn"

export type ChartHeight = number | "fill" | "analyze"

const GROWTH_CONFIG = {
  income: { label: "Income", color: "var(--chart-2)" },
  spending: { label: "Spending", color: "var(--chart-1)" },
  cumulativeNet: { label: "Cumulative Net", color: "var(--chart-3)" },
} satisfies ChartConfig

const COMBO_MONTH_CONFIG = {
  spending: { label: "Spending", color: "var(--chart-5)" },
  txCount: { label: "Transactions", color: "var(--chart-3)" },
} satisfies ChartConfig

const DAILY_COMBO_CONFIG = {
  dailySpend: { label: "Daily Spend", color: "var(--chart-5)" },
  cumulativeSpend: { label: "Cumulative", color: "var(--chart-2)" },
} satisfies ChartConfig

const SCATTER_CONFIG = {
  amount: { label: "Amount", color: "var(--chart-3)" },
} satisfies ChartConfig

const CATEGORY_CONFIG = {
  amount: { label: "Spent", color: "var(--chart-1)" },
} satisfies ChartConfig

function chartBoxProps(height: ChartHeight) {
  if (height === "fill") {
    return {
      wrapperClass: "h-full w-full min-w-0 min-h-[260px] lg:min-h-[340px]",
      containerClass: "aspect-auto h-full w-full min-w-0 min-h-[260px] lg:min-h-[340px]",
      style: undefined,
    }
  }
  if (height === "analyze") {
    return {
      wrapperClass: "h-[244px] w-full min-w-0 sm:h-[377px]",
      containerClass: "aspect-auto h-full w-full min-w-0",
      style: undefined,
    }
  }
  return {
    wrapperClass: "w-full min-w-0",
    containerClass: "aspect-auto w-full min-w-0",
    style: { height },
  }
}

function resolveHoverIndex(state: MouseHandlerDataParam | undefined): number | null {
  const raw = state?.activeTooltipIndex
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) return raw
  if (typeof raw === "string") {
    const parsed = Number.parseInt(raw, 10)
    if (Number.isFinite(parsed) && parsed >= 0) return parsed
  }
  return null
}

function ChartFocusBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-[8px] flex min-h-[42px] flex-wrap items-center justify-between gap-x-[13px] gap-y-[5px] border-b border-border/50 pb-[8px]">
      {children}
    </div>
  )
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-[6px] text-[13px] leading-[21px] text-muted-foreground">
      <span className="size-[8px] rounded-[2px]" style={{ backgroundColor: color }} />
      <span>{label}</span>
    </span>
  )
}

export interface GrowthSeriesPoint {
  month: string
  shortMonth: string
  fullName: string
  income: number
  spending: number
  net: number
  cumulativeNet: number
  txCount: number
  avgTicket: number
  savingRate: number | null
}

export function buildGrowthSeries(months: MonthlyBreakdown[]): GrowthSeriesPoint[] {
  const sorted = [...months].sort((a, b) => a.month.localeCompare(b.month))
  let runningNet = 0
  return sorted.map((m) => {
    const income = Number(m.incomeTotal || 0)
    const spending = Number(m.total || 0)
    const net = Number(m.netSavings ?? income - spending)
    runningNet += net
    const txCount = Number(m.transactionCount || 0)
    return {
      month: m.month,
      shortMonth: formatMonthName(m.month).slice(0, 3),
      fullName: formatMonthName(m.month),
      income,
      spending,
      net,
      cumulativeNet: runningNet,
      txCount,
      avgTicket: txCount > 0 ? Math.round(spending / txCount) : 0,
      savingRate: income > 0 ? Math.round((net / income) * 100) : null,
    }
  })
}

export function CashflowGrowthLineChart({
  months,
  height = 233,
  hideFocusBar = false,
  onHoverChange,
}: {
  months: MonthlyBreakdown[]
  height?: ChartHeight
  hideFocusBar?: boolean
  onHoverChange?: (point: GrowthSeriesPoint | null) => void
}) {
  const uid = useId().replace(/:/g, "")
  const series = useMemo(() => buildGrowthSeries(months), [months])
  const {
    hovered: hoveredIdx,
    onEnter: enterIdx,
    onLeave: leaveIdx,
  } = useDebouncedHover<number>(500, (idx) => {
    onHoverChange?.(idx !== null ? series[idx] ?? null : null)
  })
  const active = hoveredIdx !== null ? series[hoveredIdx] : null
  const box = chartBoxProps(height)
  const isFill = height === "fill"
  const strokeW = isFill ? 3 : 2

  const peakIncome = [...series].sort((a, b) => b.income - a.income)[0]
  const peakSpend = [...series].sort((a, b) => b.spending - a.spending)[0]

  function handleHover(idx: number | null) {
    if (idx === null) leaveIdx()
    else enterIdx(idx)
  }

  return (
    <div className={cn("flex min-w-0 flex-col", isFill && "h-full min-h-0")}>
      {!hideFocusBar && (
        <ChartFocusBar>
          {active ? (
            <div className="flex w-full flex-wrap items-baseline justify-between gap-x-[13px] gap-y-[3px]">
              <div>
                <p className="text-[12px] text-muted-foreground">{active.fullName}</p>
                <p className="tabular text-[21px] leading-[26px] font-bold tracking-tight text-blue-600 dark:text-blue-400">
                  Cumul <RollingIDR value={active.cumulativeNet} fast />
                </p>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-[13px] gap-y-[2px]">
                <span className="text-[16px] leading-[24px] font-bold text-emerald-600 dark:text-emerald-400">
                  +<RollingIDR value={active.income} fast />
                </span>
                <span className="text-[16px] leading-[24px] font-bold text-foreground">
                  -<RollingIDR value={active.spending} fast />
                </span>
              </div>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-x-[13px] gap-y-[3px]">
              <div className="flex flex-wrap items-center gap-x-[13px] gap-y-[3px]">
                <LegendDot color="var(--chart-2)" label="Income" />
                <LegendDot color="var(--chart-1)" label="Spending" />
                <LegendDot color="var(--chart-3)" label="Cumulative Net" />
              </div>
              {peakIncome && peakSpend && (
                <span className="tabular text-[12px] text-muted-foreground">
                  Peak In: {peakIncome.shortMonth} · Peak Out: {peakSpend.shortMonth}
                </span>
              )}
            </div>
          )}
        </ChartFocusBar>
      )}

      <ChartReveal mode="wipe" className={cn(box.wrapperClass, isFill && "min-h-0 flex-1")}>
        <ChartContainer
          config={GROWTH_CONFIG}
          className={cn(box.containerClass, isFill && "min-h-0")}
          style={box.style}
        >
          <ComposedChart
            accessibilityLayer
            data={series}
            margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
            onMouseMove={(state) => handleHover(resolveHoverIndex(state))}
            onMouseLeave={() => handleHover(null)}
          >
            <defs>
              <linearGradient id={`fillIncome-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-income)" stopOpacity={0.34} />
                <stop offset="95%" stopColor="var(--color-income)" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id={`fillSpending-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-spending)" stopOpacity={0.21} />
                <stop offset="95%" stopColor="var(--color-spending)" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id={`fillCum-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-cumulativeNet)" stopOpacity={0.21} />
                <stop offset="95%" stopColor="var(--color-cumulativeNet)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="shortMonth"
              tickLine={false}
              tickMargin={8}
              axisLine={false}
              tick={{ fontSize: 13 }}
            />
            <YAxis
              yAxisId="left"
              tickLine={false}
              axisLine={false}
              width={60}
              tick={{ fontSize: 13 }}
              tickFormatter={(v) => fmtCompact(Number(v))}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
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
              yAxisId="left"
              type="natural"
              dataKey="income"
              fill={`url(#fillIncome-${uid})`}
              stroke="var(--color-income)"
              strokeWidth={strokeW}
              dot={false}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
            <Area
              yAxisId="left"
              type="natural"
              dataKey="spending"
              fill={`url(#fillSpending-${uid})`}
              stroke="var(--color-spending)"
              strokeWidth={strokeW}
              dot={false}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
            <Area
              yAxisId="right"
              type="natural"
              dataKey="cumulativeNet"
              fill={`url(#fillCum-${uid})`}
              stroke="var(--color-cumulativeNet)"
              strokeWidth={strokeW}
              strokeDasharray="5 3"
              dot={false}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
            {peakIncome && peakIncome.income > 0 && (
              <ReferenceDot
                yAxisId="left"
                x={peakIncome.shortMonth}
                y={peakIncome.income}
                r={4.5}
                fill="var(--chart-2)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
            {peakSpend && peakSpend.spending > 0 && (
              <ReferenceDot
                yAxisId="left"
                x={peakSpend.shortMonth}
                y={peakSpend.spending}
                r={4.5}
                fill="var(--chart-1)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
          </ComposedChart>
        </ChartContainer>
      </ChartReveal>
    </div>
  )
}

export function SpendVsCountComboChart({
  months,
  activeMonth,
  onSelectMonth,
  height = 233,
  hideFocusBar = false,
  onHoverChange,
}: {
  months: MonthlyBreakdown[]
  activeMonth: string
  onSelectMonth?: (month: string) => void
  height?: ChartHeight
  hideFocusBar?: boolean
  onHoverChange?: (point: GrowthSeriesPoint | null) => void
}) {
  const uid = useId().replace(/:/g, "")
  const series = useMemo(() => buildGrowthSeries(months), [months])
  const {
    hovered: hoveredIdx,
    onEnter: enterIdx,
    onLeave: leaveIdx,
  } = useDebouncedHover<number>(500, (idx) => {
    onHoverChange?.(idx !== null ? series[idx] ?? null : null)
  })
  const active = hoveredIdx !== null ? series[hoveredIdx] : null
  const box = chartBoxProps(height)
  const isFill = height === "fill"
  const strokeW = isFill ? 3 : 2
  const peakCount = [...series].sort((a, b) => b.txCount - a.txCount)[0]

  function handleHover(idx: number | null) {
    if (idx === null) leaveIdx()
    else enterIdx(idx)
  }

  return (
    <div className={cn("flex min-w-0 flex-col", isFill && "h-full min-h-0")}>
      {!hideFocusBar && (
        <ChartFocusBar>
          {active ? (
            <div className="flex w-full flex-wrap items-baseline justify-between gap-x-[13px] gap-y-[3px]">
              <div>
                <p className="text-[12px] text-muted-foreground">{active.fullName}</p>
                <p className="tabular text-[21px] leading-[26px] font-bold tracking-tight text-foreground">
                  <RollingIDR value={active.spending} fast />
                </p>
              </div>
              <span className="tabular text-[16px] leading-[24px] font-bold text-blue-600 dark:text-blue-400">
                {active.txCount}x · Avg <RollingIDR value={active.avgTicket} fast />
              </span>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-x-[13px] gap-y-[3px]">
              <div className="flex flex-wrap items-center gap-x-[13px] gap-y-[3px]">
                <LegendDot color="var(--chart-5)" label="Spending" />
                <LegendDot color="var(--chart-3)" label="Transactions" />
              </div>
              {peakCount && peakCount.txCount > 0 && (
                <span className="tabular text-[12px] text-muted-foreground">
                  Most Active: {peakCount.shortMonth} ({peakCount.txCount}x)
                </span>
              )}
            </div>
          )}
        </ChartFocusBar>
      )}

      <ChartReveal mode="wipe" className={cn(box.wrapperClass, isFill && "min-h-0 flex-1")}>
        <ChartContainer
          config={COMBO_MONTH_CONFIG}
          className={cn(box.containerClass, isFill && "min-h-0")}
          style={box.style}
        >
          <ComposedChart
            accessibilityLayer
            data={series}
            margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
            onMouseMove={(state) => handleHover(resolveHoverIndex(state))}
            onMouseLeave={() => handleHover(null)}
          >
            <defs>
              <linearGradient id={`fillCount-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-txCount)" stopOpacity={0.21} />
                <stop offset="95%" stopColor="var(--color-txCount)" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="shortMonth"
              tickLine={false}
              tickMargin={8}
              axisLine={false}
              tick={{ fontSize: 13 }}
            />
            <YAxis
              yAxisId="left"
              tickLine={false}
              axisLine={false}
              width={60}
              tick={{ fontSize: 13 }}
              tickFormatter={(v) => fmtCompact(Number(v))}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickLine={false}
              axisLine={false}
              width={34}
              tick={{ fontSize: 13 }}
            />
            <ChartTooltip cursor={false} content={() => null} />
            <Bar
              yAxisId="left"
              dataKey="spending"
              fill="var(--color-spending)"
              radius={[5, 5, 0, 0]}
              barSize={isFill ? 34 : 21}
              minPointSize={5}
              isAnimationActive={false}
            >
              {series.map((entry, idx) => {
                const isSelected = entry.month === activeMonth
                const isDimmed = hoveredIdx !== null && hoveredIdx !== idx
                return (
                  <Cell
                    key={entry.month}
                    fill={
                      hoveredIdx === idx || isSelected ? "var(--chart-1)" : "var(--chart-5)"
                    }
                    fillOpacity={
                      isDimmed ? 0.16 : hoveredIdx === idx ? 0.95 : isSelected ? 0.85 : 0.38
                    }
                    className={onSelectMonth ? "cursor-pointer" : undefined}
                    onClick={onSelectMonth ? () => onSelectMonth(entry.month) : undefined}
                  />
                )
              })}
            </Bar>
            <Area
              yAxisId="right"
              type="natural"
              dataKey="txCount"
              fill={`url(#fillCount-${uid})`}
              stroke="var(--color-txCount)"
              strokeWidth={strokeW}
              dot={false}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
            {peakCount && peakCount.txCount > 0 && (
              <ReferenceDot
                yAxisId="right"
                x={peakCount.shortMonth}
                y={peakCount.txCount}
                r={4.5}
                fill="var(--chart-3)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
          </ComposedChart>
        </ChartContainer>
      </ChartReveal>
    </div>
  )
}

export interface DailySeriesPoint {
  day: number
  date: string
  dailySpend: number
  cumulativeSpend: number
  count: number
}

export function buildDailySeries(transactions: TransactionItem[]): DailySeriesPoint[] {
  const expenses = transactions.filter((t) => t.type === "expense" && !t.excludedFromReports)
  const dayMap = new Map<number, { spend: number; count: number; date: string }>()
  expenses.forEach((t) => {
    const d = Number((t.date || "").slice(8, 10))
    if (d >= 1 && d <= 31) {
      const prev = dayMap.get(d) || { spend: 0, count: 0, date: t.date }
      prev.spend += Number(t.amount || 0)
      prev.count += 1
      dayMap.set(d, prev)
    }
  })

  if (dayMap.size === 0) return []

  let running = 0
  const maxDay = Math.max(...dayMap.keys())
  return Array.from({ length: maxDay }, (_, i) => {
    const day = i + 1
    const entry = dayMap.get(day)
    const dailySpend = entry?.spend || 0
    running += dailySpend
    return {
      day,
      date: entry?.date || `Day ${day}`,
      dailySpend,
      cumulativeSpend: running,
      count: entry?.count || 0,
    }
  })
}

export function DailyCumulativeComboChart({
  transactions,
  height = 233,
  hideFocusBar = false,
  onHoverChange,
}: {
  transactions: TransactionItem[]
  height?: ChartHeight
  hideFocusBar?: boolean
  onHoverChange?: (point: DailySeriesPoint | null) => void
}) {
  const uid = useId().replace(/:/g, "")
  const series = useMemo(() => buildDailySeries(transactions), [transactions])
  const {
    hovered: hoveredIdx,
    onEnter: enterIdx,
    onLeave: leaveIdx,
  } = useDebouncedHover<number>(500, (idx) => {
    onHoverChange?.(idx !== null ? series[idx] ?? null : null)
  })
  const active = hoveredIdx !== null ? series[hoveredIdx] : null
  const box = chartBoxProps(height)
  const isFill = height === "fill"
  const peakDay = [...series].sort((a, b) => b.dailySpend - a.dailySpend)[0]

  function handleHover(idx: number | null) {
    if (idx === null) leaveIdx()
    else enterIdx(idx)
  }

  if (series.length === 0) {
    return (
      <p className="py-[55px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No daily expenses recorded this month.
      </p>
    )
  }

  return (
    <div className={cn("flex min-w-0 flex-col", isFill && "h-full min-h-0")}>
      {!hideFocusBar && (
        <ChartFocusBar>
          {active ? (
            <div className="flex w-full flex-wrap items-baseline justify-between gap-x-[13px] gap-y-[3px]">
              <div>
                <p className="text-[12px] text-muted-foreground">
                  Day {active.day} ({active.date}) · {active.count}x
                </p>
                <p className="tabular text-[21px] leading-[26px] font-bold tracking-tight text-foreground">
                  <RollingIDR value={active.dailySpend} fast />
                </p>
              </div>
              <span className="tabular text-[16px] leading-[24px] font-bold text-emerald-600 dark:text-emerald-400">
                Cumul <RollingIDR value={active.cumulativeSpend} fast />
              </span>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-x-[13px] gap-y-[3px]">
              <div className="flex flex-wrap items-center gap-x-[13px] gap-y-[3px]">
                <LegendDot color="var(--chart-5)" label="Daily Spend" />
                <LegendDot color="var(--chart-2)" label="Cumulative" />
              </div>
              {peakDay && peakDay.dailySpend > 0 && (
                <span className="tabular text-[12px] text-muted-foreground">
                  Peak Day {peakDay.day}: {fmtCompact(peakDay.dailySpend)}
                </span>
              )}
            </div>
          )}
        </ChartFocusBar>
      )}

      <ChartReveal mode="wipe" className={cn(box.wrapperClass, isFill && "min-h-0 flex-1")}>
        <ChartContainer
          config={DAILY_COMBO_CONFIG}
          className={cn(box.containerClass, isFill && "min-h-0")}
          style={box.style}
        >
          <ComposedChart
            accessibilityLayer
            data={series}
            margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
            onMouseMove={(state) => handleHover(resolveHoverIndex(state))}
            onMouseLeave={() => handleHover(null)}
          >
            <defs>
              <linearGradient id={`fillDailyCum-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-cumulativeSpend)" stopOpacity={0.34} />
                <stop offset="95%" stopColor="var(--color-cumulativeSpend)" stopOpacity={0.02} />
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
              yAxisId="left"
              tickLine={false}
              axisLine={false}
              width={60}
              tick={{ fontSize: 13 }}
              tickFormatter={(v) => fmtCompact(Number(v))}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickLine={false}
              axisLine={false}
              width={60}
              tick={{ fontSize: 13 }}
              tickFormatter={(v) => fmtCompact(Number(v))}
            />
            <ChartTooltip cursor={false} content={() => null} />
            <Bar
              yAxisId="left"
              dataKey="dailySpend"
              fill="var(--color-dailySpend)"
              radius={[3, 3, 0, 0]}
              barSize={isFill ? 13 : 8}
              isAnimationActive={false}
            >
              {series.map((entry, idx) => (
                <Cell
                  key={entry.day}
                  fill={
                    hoveredIdx === idx || peakDay?.day === entry.day
                      ? "var(--chart-1)"
                      : "var(--chart-5)"
                  }
                  fillOpacity={
                    hoveredIdx === null
                      ? peakDay?.day === entry.day
                        ? 0.85
                        : 0.34
                      : hoveredIdx === idx
                      ? 0.95
                      : 0.14
                  }
                />
              ))}
            </Bar>
            <Area
              yAxisId="right"
              type="natural"
              dataKey="cumulativeSpend"
              fill={`url(#fillDailyCum-${uid})`}
              stroke="var(--color-cumulativeSpend)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
            {peakDay && peakDay.dailySpend > 0 && (
              <ReferenceDot
                yAxisId="right"
                x={peakDay.day}
                y={peakDay.cumulativeSpend}
                r={4.5}
                fill="var(--chart-2)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            )}
          </ComposedChart>
        </ChartContainer>
      </ChartReveal>
    </div>
  )
}

export interface ScatterExpensePoint {
  day: number
  amount: number
  date: string
  description: string
  categoryLabel: string
}

export function MonthlyExpenseScatterChart({
  transactions,
  height = 233,
  hideFocusBar = false,
  onHoverChange,
}: {
  transactions: TransactionItem[]
  height?: ChartHeight
  hideFocusBar?: boolean
  onHoverChange?: (point: ScatterExpensePoint | null) => void
}) {
  const box = chartBoxProps(height)
  const isFill = height === "fill"
  const points = useMemo<ScatterExpensePoint[]>(
    () =>
      transactions
        .filter((t) => t.type === "expense" && !t.excludedFromReports)
        .map((t) => ({
          day: Number((t.date || "").slice(8, 10) || 1),
          amount: Number(t.amount || 0),
          date: t.date,
          description: t.description || t.categoryLabel || t.category,
          categoryLabel: t.categoryLabel || t.category,
        })),
    [transactions]
  )

  const {
    hovered: hoveredIdx,
    onEnter: enterIdx,
    onLeave: leaveIdx,
  } = useDebouncedHover<number>(500, (idx) => {
    onHoverChange?.(idx !== null ? points[idx] ?? null : null)
  })

  if (points.length === 0) {
    return (
      <p className="py-[55px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No expense transactions to plot yet.
      </p>
    )
  }

  let outlierIdx = 0
  points.forEach((p, idx) => {
    if (p.amount > points[outlierIdx].amount) outlierIdx = idx
  })
  const outlier = points[outlierIdx]
  const active = hoveredIdx !== null ? points[hoveredIdx] : null

  function handleScatterMove(idx: number | null) {
    if (idx !== null) enterIdx(idx)
  }

  return (
    <div className={cn("flex min-w-0 flex-col", isFill && "h-full min-h-0")}>
      {!hideFocusBar && (
        <ChartFocusBar>
          {active ? (
            <div className="flex w-full flex-wrap items-baseline justify-between gap-x-[13px] gap-y-[3px]">
              <div className="min-w-0">
                <p className="tabular truncate text-[12px] text-muted-foreground">
                  {active.date} · {active.categoryLabel}
                </p>
                <p className="truncate text-[21px] leading-[26px] font-bold tracking-tight text-foreground">
                  {active.description}
                </p>
              </div>
              <span className="tabular shrink-0 text-[21px] leading-[26px] font-bold text-red-600 dark:text-red-400">
                -<RollingIDR value={active.amount} fast />
              </span>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-x-[13px] gap-y-[3px]">
              <LegendDot color="var(--chart-3)" label={`Expenses (${points.length})`} />
              {outlier && (
                <span className="tabular text-[12px] text-muted-foreground">
                  Outlier POI: {outlier.description} ({fmtCompact(outlier.amount)})
                </span>
              )}
            </div>
          )}
        </ChartFocusBar>
      )}

      <ChartReveal mode="bloom" className={cn(box.wrapperClass, isFill && "min-h-0 flex-1")}>
        <ChartContainer
          config={SCATTER_CONFIG}
          className={cn(box.containerClass, isFill && "min-h-0")}
          style={box.style}
        >
          <ScatterChart
            accessibilityLayer
            margin={{ top: 8, right: 13, left: 0, bottom: 0 }}
            onMouseMove={(state) => handleScatterMove(resolveHoverIndex(state))}
            onMouseLeave={leaveIdx}
          >
            <CartesianGrid />
            <XAxis
              dataKey="day"
              type="number"
              name="Day"
              domain={[1, 31]}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 13 }}
            />
            <YAxis
              dataKey="amount"
              type="number"
              name="Amount"
              tickLine={false}
              axisLine={false}
              width={60}
              tick={{ fontSize: 13 }}
              tickFormatter={(v) => fmtCompact(Number(v))}
            />
            <ChartTooltip cursor={{ strokeDasharray: "3 3" }} content={() => null} />
            <Scatter
              name="Expenses"
              data={points}
              fill="var(--color-amount)"
              isAnimationActive={false}
              onMouseEnter={(_pt, idx) => enterIdx(idx)}
            >
              {points.map((p, idx) => (
                <Cell
                  key={`${p.date}-${idx}`}
                  fill={
                    hoveredIdx === idx
                      ? "var(--chart-1)"
                      : idx === outlierIdx
                      ? "var(--destructive)"
                      : "var(--color-amount)"
                  }
                  fillOpacity={
                    hoveredIdx === null
                      ? idx === outlierIdx
                        ? 1
                        : 0.72
                      : hoveredIdx === idx
                      ? 1
                      : 0.16
                  }
                />
              ))}
            </Scatter>
          </ScatterChart>
        </ChartContainer>
      </ChartReveal>
    </div>
  )
}

export function AnnualMonthScatterChart({
  months,
  height = 233,
  hideFocusBar = false,
  onHoverChange,
}: {
  months: MonthlyBreakdown[]
  height?: ChartHeight
  hideFocusBar?: boolean
  onHoverChange?: (point: GrowthSeriesPoint | null) => void
}) {
  const points = useMemo(() => buildGrowthSeries(months), [months])
  const {
    hovered: hoveredIdx,
    onEnter: enterIdx,
    onLeave: leaveIdx,
  } = useDebouncedHover<number>(500, (idx) => {
    onHoverChange?.(idx !== null ? points[idx] ?? null : null)
  })
  const active = hoveredIdx !== null ? points[hoveredIdx] : null
  const box = chartBoxProps(height)
  const isFill = height === "fill"

  let peakIdx = 0
  points.forEach((p, idx) => {
    if (p.spending > points[peakIdx].spending) peakIdx = idx
  })
  const peak = points[peakIdx]

  function handleScatterMove(idx: number | null) {
    if (idx !== null) enterIdx(idx)
  }

  return (
    <div className={cn("flex min-w-0 flex-col", isFill && "h-full min-h-0")}>
      {!hideFocusBar && (
        <ChartFocusBar>
          {active ? (
            <div className="flex w-full flex-wrap items-baseline justify-between gap-x-[13px] gap-y-[3px]">
              <div>
                <p className="text-[12px] text-muted-foreground">
                  {active.fullName} · {active.txCount}x
                </p>
                <p className="tabular text-[21px] leading-[26px] font-bold tracking-tight text-foreground">
                  <RollingIDR value={active.spending} fast />
                </p>
              </div>
              <span className="tabular text-[16px] leading-[24px] font-bold text-emerald-600 dark:text-emerald-400">
                In <RollingIDR value={active.income} fast />
              </span>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-x-[13px] gap-y-[3px]">
              <LegendDot color="var(--chart-3)" label="Monthly Count vs Spend" />
              {peak && (
                <span className="tabular text-[12px] text-muted-foreground">
                  Peak POI: {peak.shortMonth} ({fmtCompact(peak.spending)})
                </span>
              )}
            </div>
          )}
        </ChartFocusBar>
      )}

      <ChartReveal mode="bloom" className={cn(box.wrapperClass, isFill && "min-h-0 flex-1")}>
        <ChartContainer
          config={SCATTER_CONFIG}
          className={cn(box.containerClass, isFill && "min-h-0")}
          style={box.style}
        >
          <ScatterChart
            accessibilityLayer
            margin={{ top: 8, right: 13, left: 0, bottom: 0 }}
            onMouseMove={(state) => handleScatterMove(resolveHoverIndex(state))}
            onMouseLeave={leaveIdx}
          >
            <CartesianGrid />
            <XAxis
              dataKey="txCount"
              type="number"
              name="Transactions"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 13 }}
            />
            <YAxis
              dataKey="spending"
              type="number"
              name="Spending"
              tickLine={false}
              axisLine={false}
              width={60}
              tick={{ fontSize: 13 }}
              tickFormatter={(v) => fmtCompact(Number(v))}
            />
            <ChartTooltip cursor={{ strokeDasharray: "3 3" }} content={() => null} />
            <Scatter
              name="Months"
              data={points}
              fill="var(--color-amount)"
              isAnimationActive={false}
              onMouseEnter={(_pt, idx) => enterIdx(idx)}
            >
              {points.map((p, idx) => (
                <Cell
                  key={p.month}
                  fill={
                    hoveredIdx === idx
                      ? "var(--chart-1)"
                      : idx === peakIdx
                      ? "var(--destructive)"
                      : "var(--color-amount)"
                  }
                  fillOpacity={
                    hoveredIdx === null
                      ? idx === peakIdx
                        ? 1
                        : 0.78
                      : hoveredIdx === idx
                      ? 1
                      : 0.16
                  }
                />
              ))}
            </Scatter>
          </ScatterChart>
        </ChartContainer>
      </ChartReveal>
    </div>
  )
}

export interface CategoryBarItem {
  category: string
  label: string
  amount: number
  sharePercent: number
}

export function CategoryBarChart({
  items,
  onSelect,
  fill = false,
  hideFocusBar = false,
  onHoverItem,
}: {
  items: CategoryBarItem[]
  onSelect?: (categoryKey: string) => void
  fill?: boolean
  hideFocusBar?: boolean
  onHoverItem?: (item: CategoryBarItem | null) => void
}) {
  const enriched = useMemo(
    () =>
      items.map((it) => ({
        ...it,
        inlineLabel: `${fmtCompact(it.amount)} · ${it.sharePercent}%`,
      })),
    [items]
  )

  const {
    hovered: hoveredIdx,
    onEnter: enterBar,
    onLeave: leaveBar,
  } = useDebouncedHover<number>(500, (idx) => {
    onHoverItem?.(idx !== null ? items[idx] ?? null : null)
  })

  if (items.length === 0) {
    return (
      <p className="py-[55px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No expenses recorded for this period yet.
      </p>
    )
  }

  const fixedHeight = Math.max(233, items.length * 34)
  const barThickness = fill ? (items.length <= 5 ? 55 : 34) : 21
  const active = hoveredIdx !== null ? enriched[hoveredIdx] : null

  return (
    <div className={cn("flex min-w-0 flex-col", fill && "h-full min-h-0")}>
      {!hideFocusBar && (
        <ChartFocusBar>
          {active ? (
            <div className="flex w-full flex-wrap items-baseline justify-between gap-x-[13px] gap-y-[3px]">
              <div className="min-w-0">
                <p className="text-[12px] text-muted-foreground">
                  {active.sharePercent}% of total spend
                </p>
                <p className="truncate text-[21px] leading-[26px] font-bold tracking-tight text-foreground">
                  {active.label}
                </p>
              </div>
              <span className="tabular shrink-0 text-[21px] leading-[26px] font-bold text-foreground">
                <RollingIDR value={active.amount} fast />
              </span>
            </div>
          ) : (
            <LegendDot
              color="var(--chart-1)"
              label={`Top: ${items[0].label} (${items[0].sharePercent}%)`}
            />
          )}
        </ChartFocusBar>
      )}

      <ChartReveal
        mode="wipe"
        className={cn("w-full min-w-0", fill && "min-h-[233px] flex-1 lg:min-h-[340px]")}
      >
        <ChartContainer
          config={CATEGORY_CONFIG}
          className={cn("aspect-auto w-full min-w-0", fill && "h-full min-h-[233px] lg:min-h-[340px]")}
          style={fill ? undefined : { height: fixedHeight }}
        >
          <BarChart
            accessibilityLayer
            data={enriched}
            layout="vertical"
            barCategoryGap={fill ? "18%" : "22%"}
            margin={
              fill
                ? { left: 5, right: 89, top: 8, bottom: 8 }
                : { left: 5, right: 8, top: 5, bottom: 5 }
            }
            onMouseMove={(state) => {
              const idx = resolveHoverIndex(state)
              if (idx !== null) enterBar(idx)
            }}
            onMouseLeave={leaveBar}
          >
            <CartesianGrid horizontal={false} />
            <YAxis
              dataKey="label"
              type="category"
              tickLine={false}
              tickMargin={5}
              axisLine={false}
              width={136}
              tick={{ fontSize: 13 }}
            />
            <XAxis type="number" hide />
            <ChartTooltip cursor={false} content={() => null} />
            <Bar
              dataKey="amount"
              fill="var(--color-amount)"
              radius={fill ? [0, 8, 8, 0] : 5}
              barSize={barThickness}
              background={fill ? { fill: "var(--muted)", radius: 8 } : undefined}
              isAnimationActive={false}
              onMouseEnter={(_d, idx) => enterBar(idx)}
            >
              {enriched.map((item, idx) => (
                <Cell
                  key={item.category}
                  fill="var(--color-amount)"
                  fillOpacity={hoveredIdx === null || hoveredIdx === idx ? 1 : 0.2}
                  className={cn(
                    "transition-opacity duration-500 ease-out",
                    onSelect && "cursor-pointer"
                  )}
                  onClick={onSelect ? () => onSelect(item.category) : undefined}
                />
              ))}
              {fill && (
                <LabelList
                  dataKey="inlineLabel"
                  position="right"
                  offset={8}
                  className="fill-muted-foreground text-[13px] font-medium"
                />
              )}
            </Bar>
          </BarChart>
        </ChartContainer>
      </ChartReveal>
    </div>
  )
}

const DONUT_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "oklch(0.64 0.08 210)",
]

const DONUT_CONFIG = {
  amount: { label: "Amount", color: "var(--chart-1)" },
} satisfies ChartConfig

export interface DonutCategoryItem {
  category: string
  label: string
  amount: number
  sharePercent: number
}

export type DonutHoverSlice = DonutCategoryItem & {
  fill: string
  topTransactions: CategoryTopTx[]
}

export function DonutTopTransactionsList({
  transactions,
  showCategory = false,
  large = false,
}: {
  transactions: CategoryTopTx[]
  showCategory?: boolean
  large?: boolean
}) {
  if (!transactions.length) return null
  return (
    <div
      className={cn(
        "border-t border-border/60",
        large ? "mt-[13px] space-y-[8px] pt-[13px]" : "mt-[8px] space-y-[5px] pt-[8px]"
      )}
    >
      <p className="text-[11px] tracking-widest text-muted-foreground uppercase">
        Top {transactions.length} Largest
      </p>
      <div className="divide-y divide-border/50">
        {transactions.map((tx, idx) => (
          <div
            key={`${tx.id}-${idx}`}
            className={cn(
              "flex items-baseline justify-between gap-[13px]",
              large ? "py-[8px]" : "py-[5px]"
            )}
          >
            <div className="min-w-0">
              <p
                className={cn(
                  "truncate font-medium text-foreground",
                  large ? "text-[13px] leading-[21px] sm:text-[16px]" : "text-[13px] leading-[21px]"
                )}
              >
                <span className="mr-[6px] text-muted-foreground">#{idx + 1}</span>
                {tx.description || tx.categoryLabel || tx.category}
              </p>
              <p className="tabular truncate text-[12px] text-muted-foreground">
                {tx.date} ·{" "}
                {showCategory
                  ? tx.categoryLabel || tx.category
                  : tx.cardName || "Manual / BCA"}
              </p>
            </div>
            <p
              className={cn(
                "tabular shrink-0 font-semibold text-foreground",
                large ? "text-[13px] leading-[21px] sm:text-[21px] sm:leading-[29px]" : "text-[13px] leading-[21px]"
              )}
            >
              {fmtIDR(tx.amount)}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

export function toTopTxList(
  transactions?: TransactionItem[],
  topByCategory?: Record<string, CategoryTopTx[]>
): CategoryTopTx[] {
  if (transactions && transactions.length > 0) {
    return transactions
      .filter((t) => t.type === "expense" && !t.excludedFromReports)
      .map((t) => ({
        id: t.id,
        date: t.date,
        amount: Number(t.amount || 0),
        description: t.description || t.categoryLabel || t.category,
        category: t.category,
        categoryLabel: t.categoryLabel,
        cardName: t.cardName,
      }))
  }
  if (topByCategory) {
    return Object.values(topByCategory).flat()
  }
  return []
}

export function CategoryDonutChart({
  items,
  centerLabel = "Total Spent",
  height = 233,
  hideSidePanel = false,
  transactions,
  topByCategory,
  onHoverSlice,
  onSelect,
}: {
  items: DonutCategoryItem[]
  centerLabel?: string
  height?: ChartHeight
  hideSidePanel?: boolean
  transactions?: TransactionItem[]
  topByCategory?: Record<string, CategoryTopTx[]>
  onHoverSlice?: (slice: DonutHoverSlice | null) => void
  onSelect?: (category: string) => void
}) {
  const { data, total } = useMemo(() => {
    const nonZero = items.filter((it) => Number(it.amount) > 0)
    const sum = nonZero.reduce((acc, it) => acc + Number(it.amount || 0), 0)
    const top5 = nonZero.slice(0, 5)
    const rest = nonZero.slice(5)
    const top5Keys = new Set(top5.map((c) => c.category))
    const allExpenses = toTopTxList(transactions, topByCategory)

    const slices =
      rest.length > 0
        ? [
            ...top5,
            {
              category: "__other__",
              label: "Other",
              amount: rest.reduce((acc, it) => acc + Number(it.amount || 0), 0),
              sharePercent: Number(
                rest.reduce((acc, it) => acc + Number(it.sharePercent || 0), 0).toFixed(1)
              ),
            },
          ]
        : top5
    return {
      total: sum,
      data: slices.map((slice, idx) => {
        const matching =
          slice.category === "__other__"
            ? allExpenses.filter((t) => !top5Keys.has(t.category))
            : allExpenses.filter((t) => t.category === slice.category)
        const topTransactions = [...matching]
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 3)
        return {
          ...slice,
          fill: DONUT_PALETTE[idx % DONUT_PALETTE.length],
          topTransactions,
        }
      }),
    }
  }, [items, transactions, topByCategory])

  const {
    hovered: hoverSource,
    onEnter: enter,
    onLeave: leave,
  } = useDebouncedHover<{
    idx: number
    from: "pie" | "list"
  }>(
    500,
    (src) => {
      const slice = src ? data[src.idx] ?? null : null
      onHoverSlice?.(slice)
    },
    (a, b) => a.idx === b.idx && a.from === b.from
  )

  const activeIdx = hoverSource?.idx ?? null
  const activeSlice = activeIdx !== null ? data[activeIdx] || null : null

  if (data.length === 0) {
    return (
      <p className="py-[34px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No expenses recorded for this period yet.
      </p>
    )
  }

  const box = chartBoxProps(height)
  const fill = height === "fill"

  return (
    <div
      className={cn(
        "grid items-center gap-[13px]",
        !hideSidePanel && "sm:grid-cols-12",
        fill && "h-full min-h-0 gap-[21px]"
      )}
    >
      <div
        className={cn(
          !hideSidePanel && "sm:col-span-6",
          fill && "h-full min-h-[260px] lg:min-h-[340px]"
        )}
        onMouseLeave={leave}
      >
        <ChartReveal mode="bloom" className={box.wrapperClass}>
          <ChartContainer config={DONUT_CONFIG} className={box.containerClass} style={box.style}>
            <PieChart>
              <Pie
                data={data}
                dataKey="amount"
                nameKey="label"
                innerRadius="58%"
                outerRadius="86%"
                strokeWidth={2}
                stroke="var(--card)"
                paddingAngle={2}
                isAnimationActive={false}
                onMouseEnter={(_d, idx) => enter({ idx, from: "pie" })}
              >
                {data.map((entry, idx) => (
                  <Cell
                    key={entry.category}
                    fill={entry.fill}
                    fillOpacity={activeIdx === null || activeIdx === idx ? 1 : 0.2}
                    className={cn(
                      "transition-opacity duration-500 ease-out",
                      onSelect && entry.category !== "__other__" && "cursor-pointer"
                    )}
                    onClick={
                      onSelect && entry.category !== "__other__"
                        ? () => onSelect(entry.category)
                        : undefined
                    }
                  />
                ))}
                <Label
                  content={({ viewBox }) => {
                    if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                      return (
                        <text
                          x={viewBox.cx}
                          y={viewBox.cy}
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) - 6}
                            className={cn(
                              "fill-foreground font-bold",
                              fill ? "text-[24px]" : "text-[16px]"
                            )}
                          >
                            {fmtCompact(activeSlice ? activeSlice.amount : total)}
                          </tspan>
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) + (fill ? 18 : 14)}
                            className={cn(
                              "fill-muted-foreground",
                              fill ? "text-[13px]" : "text-[12px]"
                            )}
                          >
                            {activeSlice ? `${activeSlice.sharePercent}%` : centerLabel}
                          </tspan>
                        </text>
                      )
                    }
                    return null
                  }}
                />
              </Pie>
            </PieChart>
          </ChartContainer>
        </ChartReveal>
      </div>

      {/* Side Inspector / Breakdown List */}
      {!hideSidePanel && (
        <div className="flex min-h-[190px] flex-col justify-center sm:col-span-6">
          <AnimatePresence mode="wait">
            {hoverSource?.from === "pie" && activeSlice ? (
              <motion.div
                key="donut-pie-spot"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
                exit={{ opacity: 0, x: -8, transition: { duration: 0.28, ease: APPLE_EXIT_EASE } }}
                className="w-full origin-left space-y-[8px]"
              >
                <div className="flex items-center gap-[8px]">
                  <span
                    className="size-[10px] shrink-0 rounded-full"
                    style={{ backgroundColor: activeSlice.fill }}
                  />
                  <span className="text-[13px] leading-[21px] font-medium text-muted-foreground sm:text-[16px]">
                    {activeSlice.label}
                  </span>
                </div>
                <p
                  className={cn(
                    "tabular font-bold tracking-tight text-foreground",
                    fill
                      ? "text-[34px] leading-[34px] sm:text-[55px] sm:leading-[55px]"
                      : "text-[34px] leading-[34px]"
                  )}
                >
                  <RollingIDR value={activeSlice.amount} fast />
                </p>
                <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground">
                  {activeSlice.sharePercent}%{" "}
                  <span className="text-[13px] font-normal">
                    of total {centerLabel.toLowerCase()}
                  </span>
                </p>
                <DonutTopTransactionsList
                  transactions={activeSlice.topTransactions}
                  showCategory={activeSlice.category === "__other__"}
                />
              </motion.div>
            ) : (
              <motion.div
                key="donut-list"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                className="divide-y divide-border"
                onMouseLeave={leave}
              >
                {data.map((slice, idx) => {
                  const isFocused = activeIdx === idx
                  const isDimmed = activeIdx !== null && activeIdx !== idx
                  return (
                    <button
                      key={slice.category}
                      type="button"
                      disabled={!onSelect || slice.category === "__other__"}
                      onMouseEnter={() => enter({ idx, from: "list" })}
                      onClick={
                        onSelect && slice.category !== "__other__"
                          ? () => onSelect(slice.category)
                          : undefined
                      }
                      className={cn(
                        "flex w-full origin-left items-center justify-between gap-[8px] py-[7px] text-left text-[13px] leading-[21px] transition-all duration-500 ease-out disabled:cursor-default",
                        isDimmed && "opacity-20",
                        isFocused && "scale-[1.03] font-semibold text-foreground"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-[8px]">
                        <span
                          className="size-[8px] shrink-0 rounded-full"
                          style={{ backgroundColor: slice.fill }}
                        />
                        <span className="truncate font-medium">{slice.label}</span>
                      </span>
                      <span className="tabular shrink-0 text-muted-foreground">
                        {isFocused ? <RollingIDR value={slice.amount} fast /> : fmtCompact(slice.amount)} ·{" "}
                        {slice.sharePercent}%
                      </span>
                    </button>
                  )
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

export interface MixSliceItem {
  id: string
  label: string
  amount: number
  sharePercent: number
}

const MIX_COLORS: Record<string, string> = {
  essentials: "var(--chart-1)",
  food: "var(--chart-2)",
  lifestyle: "var(--chart-3)",
}

export function SpendingMixDonutChart({
  buckets,
  transactions,
  topByCategory,
}: {
  buckets: MixSliceItem[]
  transactions?: TransactionItem[]
  topByCategory?: Record<string, CategoryTopTx[]>
}) {
  const {
    hovered: hoverSource,
    onEnter: enter,
    onLeave: leave,
  } = useDebouncedHover<{
    idx: number
    from: "pie" | "list"
  }>(500, undefined, (a, b) => a.idx === b.idx && a.from === b.from)
  const total = buckets.reduce((acc, b) => acc + Number(b.amount || 0), 0)
  const data = useMemo(() => {
    const allExpenses = toTopTxList(transactions, topByCategory)
    return buckets
      .filter((b) => b.amount > 0)
      .map((b) => ({
        ...b,
        fill: MIX_COLORS[b.id] || "var(--chart-5)",
        topTransactions: allExpenses
          .filter((t) => getSpendingBucketId(t.category) === b.id)
          .sort((a, b2) => b2.amount - a.amount)
          .slice(0, 3),
      }))
  }, [buckets, transactions, topByCategory])

  if (data.length === 0) {
    return (
      <p className="py-[21px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No spending breakdown yet.
      </p>
    )
  }

  const activeIdx = hoverSource?.idx ?? null
  const activeSlice = activeIdx !== null ? data[activeIdx] : null

  return (
    <div className="grid items-center gap-[13px] sm:grid-cols-12">
      <div className="sm:col-span-5" onMouseLeave={leave}>
        <ChartReveal mode="bloom" className="h-[195px] w-full min-w-0">
          <ChartContainer config={DONUT_CONFIG} className="aspect-auto h-full w-full min-w-0">
            <PieChart>
              <Pie
                data={data}
                dataKey="amount"
                nameKey="label"
                innerRadius="56%"
                outerRadius="86%"
                strokeWidth={2}
                stroke="var(--card)"
                paddingAngle={2}
                isAnimationActive={false}
                onMouseEnter={(_d, idx) => enter({ idx, from: "pie" })}
              >
                {data.map((entry, idx) => (
                  <Cell
                    key={entry.id}
                    fill={entry.fill}
                    fillOpacity={activeIdx === null || activeIdx === idx ? 1 : 0.2}
                    className="transition-opacity duration-500 ease-out"
                  />
                ))}
                <Label
                  content={({ viewBox }) => {
                    if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                      return (
                        <text
                          x={viewBox.cx}
                          y={viewBox.cy}
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) - 6}
                            className="fill-foreground text-[15px] font-bold"
                          >
                            {fmtCompact(activeSlice ? activeSlice.amount : total)}
                          </tspan>
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) + 13}
                            className="fill-muted-foreground text-[11px]"
                          >
                            {activeSlice ? `${activeSlice.sharePercent}%` : "Total Spend"}
                          </tspan>
                        </text>
                      )
                    }
                    return null
                  }}
                />
              </Pie>
            </PieChart>
          </ChartContainer>
        </ChartReveal>
      </div>

      <div className="flex min-h-[155px] flex-col justify-center sm:col-span-7">
        <AnimatePresence mode="wait">
          {hoverSource?.from === "pie" && activeSlice ? (
            <motion.div
              key="mix-pie-spot"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
              exit={{ opacity: 0, x: -8, transition: { duration: 0.28, ease: APPLE_EXIT_EASE } }}
              className="w-full origin-left space-y-[8px]"
            >
              <div className="flex items-center gap-[8px]">
                <span
                  className="size-[10px] shrink-0 rounded-full"
                  style={{ backgroundColor: activeSlice.fill }}
                />
                <span className="text-[13px] leading-[21px] font-medium text-muted-foreground">
                  {activeSlice.label}
                </span>
              </div>
              <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight text-foreground">
                <RollingIDR value={activeSlice.amount} fast />
              </p>
              <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground">
                {activeSlice.sharePercent}%{" "}
                <span className="text-[13px] font-normal">of total spending</span>
              </p>
              <DonutTopTransactionsList
                transactions={activeSlice.topTransactions}
                showCategory
              />
            </motion.div>
          ) : (
            <motion.div
              key="mix-list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
              className="space-y-[13px]"
              onMouseLeave={leave}
            >
              <div className="flex h-[13px] w-full overflow-hidden rounded-[5px] bg-muted">
                {data.map((b, idx) => (
                  <div
                    key={b.id}
                    onMouseEnter={() => enter({ idx, from: "list" })}
                    className={cn(
                      "transition-opacity duration-500 ease-out",
                      activeIdx !== null && activeIdx !== idx && "opacity-20"
                    )}
                    style={{ width: `${b.sharePercent}%`, backgroundColor: b.fill }}
                  />
                ))}
              </div>

              <div className="divide-y divide-border">
                {data.map((b, idx) => {
                  const isFocused = activeIdx === idx
                  const isDimmed = activeIdx !== null && activeIdx !== idx
                  return (
                    <div
                      key={b.id}
                      onMouseEnter={() => enter({ idx, from: "list" })}
                      className={cn(
                        "flex origin-left items-center justify-between gap-[8px] py-[8px] text-[13px] leading-[21px] transition-all duration-500 ease-out",
                        isDimmed && "opacity-20",
                        isFocused && "scale-[1.03] font-semibold text-foreground"
                      )}
                    >
                      <span className="inline-flex items-center gap-[8px] font-medium">
                        <span
                          className="size-[8px] rounded-full"
                          style={{ backgroundColor: b.fill }}
                        />
                        <span>{b.label}</span>
                      </span>
                      <span className="tabular text-muted-foreground">
                        {isFocused ? <RollingIDR value={b.amount} fast /> : fmtIDR(b.amount)} ·{" "}
                        {b.sharePercent}%
                      </span>
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

const BALANCE_CONFIG = {
  balance: { label: "Balance", color: "var(--chart-2)" },
} satisfies ChartConfig

export interface BalanceAccountItem {
  id: string
  name: string
  type?: string
  balance: number
}

export function BalanceSheetChart({
  wallets,
  assets,
  liabilities,
  netWorth,
  height = 233,
}: {
  wallets: BalanceAccountItem[]
  assets: number
  liabilities: number
  netWorth: number
  height?: ChartHeight
}) {
  const {
    hovered: hoveredIdx,
    onEnter: enterBar,
    onLeave: leaveBar,
  } = useDebouncedHover<number>(500)
  const rows = [...wallets]
    .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0))
    .map((w) => ({
      id: w.id,
      name: w.name,
      balance: Number(w.balance || 0),
    }))

  const active = hoveredIdx !== null ? rows[hoveredIdx] : null
  const box = chartBoxProps(height)
  const fill = height === "fill"

  return (
    <div
      className={cn(
        "space-y-[13px]",
        fill && "flex h-full min-h-0 flex-col gap-[13px] space-y-0"
      )}
    >
      <div className="min-h-[46px] shrink-0 border-b border-border/60 pb-[13px] text-[13px] leading-[21px]">
        <AnimatePresence mode="wait">
          {active ? (
            <motion.div
              key="bs-active"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.25, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.2, ease: APPLE_EXIT_EASE } }}
              className="flex items-baseline justify-between gap-[13px]"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{active.name}</p>
                <p className="text-[12px] text-muted-foreground">
                  {active.balance >= 0 && assets > 0
                    ? `${((active.balance / assets) * 100).toFixed(1)}% of total assets`
                    : active.balance < 0
                    ? "Negative liability balance"
                    : "Zero balance"}
                </p>
              </div>
              <p
                className={cn(
                  "tabular shrink-0 font-bold",
                  fill ? "text-[34px] leading-[34px]" : "text-[21px] leading-[21px]",
                  active.balance >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
                )}
              >
                <RollingIDR value={active.balance} fast />
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="bs-summary"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.25, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.2, ease: APPLE_EXIT_EASE } }}
              className="grid grid-cols-3 gap-[8px]"
            >
              <div className="min-w-0">
                <p className="truncate text-[12px] text-muted-foreground">Assets</p>
                <p className="tabular truncate font-semibold text-emerald-600 dark:text-emerald-400">
                  {fmtCompact(assets)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[12px] text-muted-foreground">Liabilities</p>
                <p
                  className={cn(
                    "tabular truncate font-semibold",
                    liabilities > 0 ? "text-red-600 dark:text-red-400" : "text-foreground"
                  )}
                >
                  {fmtCompact(liabilities)}
                </p>
              </div>
              <div className="min-w-0 text-right">
                <p className="truncate text-[12px] text-muted-foreground">Net Worth</p>
                <p
                  className={cn(
                    "tabular truncate font-semibold",
                    netWorth >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-red-600 dark:text-red-400"
                  )}
                >
                  {fmtCompact(netWorth)}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {rows.length === 0 ? (
        <p className="py-[21px] text-center text-[13px] leading-[21px] text-muted-foreground">
          No account balance records found.
        </p>
      ) : (
        <ChartReveal
          mode="wipe"
          className={cn(box.wrapperClass, fill && "min-h-0 flex-1")}
        >
          <ChartContainer
            config={BALANCE_CONFIG}
            className={cn(box.containerClass, fill && "min-h-0")}
            style={box.style}
          >
            <BarChart
              accessibilityLayer
              data={rows}
              layout="vertical"
              margin={{ left: 5, right: 13, top: 5, bottom: 5 }}
              onMouseMove={(state) => {
                const idx = resolveHoverIndex(state)
                if (idx !== null) enterBar(idx)
              }}
              onMouseLeave={leaveBar}
            >
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="name"
                type="category"
                tickLine={false}
                tickMargin={5}
                axisLine={false}
                width={116}
                tick={{ fontSize: 12 }}
              />
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => fmtCompact(Number(v))}
                tick={{ fontSize: 12 }}
              />
              <ReferenceLine x={0} stroke="var(--border)" strokeWidth={1.5} />
              <ChartTooltip cursor={false} content={() => null} />
              <Bar
                dataKey="balance"
                radius={5}
                barSize={21}
                isAnimationActive={false}
                onMouseEnter={(_d, idx) => enterBar(idx)}
              >
                {rows.map((entry, idx) => (
                  <Cell
                    key={entry.id}
                    fill={entry.balance >= 0 ? "var(--chart-2)" : "var(--destructive)"}
                    fillOpacity={hoveredIdx === null || hoveredIdx === idx ? 1 : 0.22}
                    className="transition-opacity duration-500 ease-out"
                  />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </ChartReveal>
      )}
    </div>
  )
}
