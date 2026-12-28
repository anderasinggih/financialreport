"use client"

import { useId } from "react"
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
  ReferenceLine,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
} from "recharts"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { ChartReveal } from "@/components/MotionPrimitives"
import type { MonthlyBreakdown, TransactionItem } from "@/lib/api"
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
      wrapperClass: "h-full w-full min-w-0 min-h-[233px] lg:min-h-[377px]",
      containerClass: "aspect-auto h-full w-full min-w-0 min-h-[233px] lg:min-h-[377px]",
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

export function buildGrowthSeries(months: MonthlyBreakdown[]) {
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
}: {
  months: MonthlyBreakdown[]
  height?: ChartHeight
}) {
  const uid = useId().replace(/:/g, "")
  const series = buildGrowthSeries(months)
  const box = chartBoxProps(height)
  const isFill = height === "fill"
  const strokeW = isFill ? 3 : 2

  return (
    <ChartReveal mode="wipe" className={box.wrapperClass}>
      <ChartContainer
        config={GROWTH_CONFIG}
        className={box.containerClass}
        style={box.style}
      >
        <ComposedChart
          accessibilityLayer
          data={series}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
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
            width={55}
            tick={{ fontSize: 13 }}
            tickFormatter={(v) => fmtCompact(Number(v))}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tickLine={false}
            axisLine={false}
            width={55}
            tick={{ fontSize: 13 }}
            tickFormatter={(v) => fmtCompact(Number(v))}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_label, payload) =>
                  String(payload?.[0]?.payload?.fullName || "")
                }
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-[13px]">
                    <span className="text-muted-foreground">
                      {GROWTH_CONFIG[name as keyof typeof GROWTH_CONFIG]?.label || String(name)}
                    </span>
                    <span className="tabular font-semibold">{fmtIDR(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Area
            yAxisId="left"
            type="natural"
            dataKey="income"
            fill={`url(#fillIncome-${uid})`}
            stroke="var(--color-income)"
            strokeWidth={strokeW}
            dot={false}
            activeDot={{ r: 5 }}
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
            activeDot={{ r: 5 }}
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
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </ChartReveal>
  )
}

export function SpendVsCountComboChart({
  months,
  activeMonth,
  onSelectMonth,
  height = 233,
}: {
  months: MonthlyBreakdown[]
  activeMonth: string
  onSelectMonth?: (month: string) => void
  height?: ChartHeight
}) {
  const uid = useId().replace(/:/g, "")
  const series = buildGrowthSeries(months)
  const box = chartBoxProps(height)
  const isFill = height === "fill"
  const strokeW = isFill ? 3 : 2

  return (
    <ChartReveal mode="wipe" className={box.wrapperClass}>
      <ChartContainer
        config={COMBO_MONTH_CONFIG}
        className={box.containerClass}
        style={box.style}
      >
        <ComposedChart
          accessibilityLayer
          data={series}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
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
            width={55}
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
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_label, payload) =>
                  String(payload?.[0]?.payload?.fullName || "")
                }
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-[13px]">
                    <span className="text-muted-foreground">
                      {name === "txCount" ? "Transactions" : "Spending"}
                    </span>
                    <span className="tabular font-semibold">
                      {name === "txCount" ? `${Number(value)}x` : fmtIDR(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            yAxisId="left"
            dataKey="spending"
            fill="var(--color-spending)"
            radius={[5, 5, 0, 0]}
            barSize={height === "fill" ? 34 : 21}
            minPointSize={5}
            isAnimationActive={false}
          >
            {series.map((entry) => (
              <Cell
                key={entry.month}
                fill={
                  entry.month === activeMonth ? "var(--chart-1)" : "var(--chart-5)"
                }
                fillOpacity={entry.month === activeMonth ? 0.85 : 0.34}
                className={onSelectMonth ? "cursor-pointer" : undefined}
                onClick={onSelectMonth ? () => onSelectMonth(entry.month) : undefined}
              />
            ))}
          </Bar>
          <Area
            yAxisId="right"
            type="natural"
            dataKey="txCount"
            fill={`url(#fillCount-${uid})`}
            stroke="var(--color-txCount)"
            strokeWidth={strokeW}
            dot={false}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </ChartReveal>
  )
}

export function buildDailySeries(transactions: TransactionItem[]) {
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
}: {
  transactions: TransactionItem[]
  height?: ChartHeight
}) {
  const uid = useId().replace(/:/g, "")
  const series = buildDailySeries(transactions)
  const box = chartBoxProps(height)

  if (series.length === 0) {
    return (
      <p className="py-[55px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No daily expenses recorded this month.
      </p>
    )
  }

  return (
    <ChartReveal mode="wipe" className={box.wrapperClass}>
      <ChartContainer
        config={DAILY_COMBO_CONFIG}
        className={box.containerClass}
        style={box.style}
      >
        <ComposedChart
          accessibilityLayer
          data={series}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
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
            width={55}
            tick={{ fontSize: 13 }}
            tickFormatter={(v) => fmtCompact(Number(v))}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tickLine={false}
            axisLine={false}
            width={55}
            tick={{ fontSize: 13 }}
            tickFormatter={(v) => fmtCompact(Number(v))}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_label, payload) =>
                  `Day ${payload?.[0]?.payload?.day || ""}`
                }
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-[13px]">
                    <span className="text-muted-foreground">
                      {name === "cumulativeSpend" ? "Cumulative" : "Daily Spend"}
                    </span>
                    <span className="tabular font-semibold">{fmtIDR(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            yAxisId="left"
            dataKey="dailySpend"
            fill="var(--color-dailySpend)"
            fillOpacity={0.34}
            radius={[3, 3, 0, 0]}
            barSize={height === "fill" ? 13 : 8}
            isAnimationActive={false}
          />
          <Area
            yAxisId="right"
            type="natural"
            dataKey="cumulativeSpend"
            fill={`url(#fillDailyCum-${uid})`}
            stroke="var(--color-cumulativeSpend)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </ChartReveal>
  )
}

export function MonthlyExpenseScatterChart({
  transactions,
  height = 233,
}: {
  transactions: TransactionItem[]
  height?: ChartHeight
}) {
  const box = chartBoxProps(height)
  const points = transactions
    .filter((t) => t.type === "expense" && !t.excludedFromReports)
    .map((t) => ({
      day: Number((t.date || "").slice(8, 10) || 1),
      amount: Number(t.amount || 0),
      date: t.date,
      description: t.description || t.categoryLabel || t.category,
      categoryLabel: t.categoryLabel || t.category,
    }))

  if (points.length === 0) {
    return (
      <p className="py-[55px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No expense transactions to plot yet.
      </p>
    )
  }

  return (
    <ChartReveal mode="bloom" className={box.wrapperClass}>
      <ChartContainer
        config={SCATTER_CONFIG}
        className={box.containerClass}
        style={box.style}
      >
        <ScatterChart accessibilityLayer margin={{ top: 8, right: 13, left: 0, bottom: 0 }}>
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
            width={55}
            tick={{ fontSize: 13 }}
            tickFormatter={(v) => fmtCompact(Number(v))}
          />
          <ChartTooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(_value, _name, item) => {
                  const p = item.payload as (typeof points)[number] | undefined
                  if (!p) return null
                  return (
                    <div className="space-y-[3px]">
                      <p className="font-semibold text-foreground">{p.description}</p>
                      <p className="tabular text-muted-foreground">
                        {p.date} · {p.categoryLabel}
                      </p>
                      <p className="tabular font-semibold">{fmtIDR(p.amount)}</p>
                    </div>
                  )
                }}
              />
            }
          />
          <Scatter
            name="Expenses"
            data={points}
            fill="var(--color-amount)"
            isAnimationActive={false}
          />
        </ScatterChart>
      </ChartContainer>
    </ChartReveal>
  )
}

export function AnnualMonthScatterChart({
  months,
  height = 233,
}: {
  months: MonthlyBreakdown[]
  height?: ChartHeight
}) {
  const points = buildGrowthSeries(months)
  const box = chartBoxProps(height)

  return (
    <ChartReveal mode="bloom" className={box.wrapperClass}>
      <ChartContainer
        config={SCATTER_CONFIG}
        className={box.containerClass}
        style={box.style}
      >
        <ScatterChart accessibilityLayer margin={{ top: 8, right: 13, left: 0, bottom: 0 }}>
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
            width={55}
            tick={{ fontSize: 13 }}
            tickFormatter={(v) => fmtCompact(Number(v))}
          />
          <ChartTooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(_value, _name, item) => {
                  const p = item.payload as (typeof points)[number] | undefined
                  if (!p) return null
                  return (
                    <div className="space-y-[3px]">
                      <p className="font-semibold text-foreground">{p.fullName}</p>
                      <p className="tabular text-muted-foreground">
                        {p.txCount} expenses · Spend {fmtIDR(p.spending)}
                      </p>
                      <p className="tabular text-muted-foreground">
                        Income {fmtIDR(p.income)}
                      </p>
                    </div>
                  )
                }}
              />
            }
          />
          <Scatter
            name="Months"
            data={points}
            fill="var(--color-amount)"
            isAnimationActive={false}
          />
        </ScatterChart>
      </ChartContainer>
    </ChartReveal>
  )
}

export function CategoryBarChart({
  items,
  onSelect,
  fill = false,
}: {
  items: { category: string; label: string; amount: number; sharePercent: number }[]
  onSelect?: (categoryKey: string) => void
  fill?: boolean
}) {
  if (items.length === 0) {
    return (
      <p className="py-[55px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No expenses recorded for this period yet.
      </p>
    )
  }

  const fixedHeight = Math.max(233, items.length * 34)
  const barThickness = fill ? (items.length <= 5 ? 55 : 34) : 21
  const enriched = items.map((it) => ({
    ...it,
    inlineLabel: `${fmtCompact(it.amount)} · ${it.sharePercent}%`,
  }))

  return (
    <ChartReveal
      mode="wipe"
      className={cn("w-full", fill && "h-full min-h-[233px] lg:min-h-[377px]")}
    >
      <ChartContainer
        config={CATEGORY_CONFIG}
        className={cn("aspect-auto w-full", fill && "h-full min-h-[233px] lg:min-h-[377px]")}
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
        >
          <CartesianGrid horizontal={false} />
          <YAxis
            dataKey="label"
            type="category"
            tickLine={false}
            tickMargin={5}
            axisLine={false}
            width={144}
            tick={{ fontSize: 13 }}
          />
          <XAxis type="number" hide />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                formatter={(value, _name, item) => (
                  <div className="flex w-full items-center justify-between gap-[13px]">
                    <span className="text-muted-foreground">
                      {item.payload?.sharePercent}% share
                    </span>
                    <span className="tabular font-semibold">{fmtIDR(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          <Bar
            dataKey="amount"
            fill="var(--color-amount)"
            radius={fill ? [0, 8, 8, 0] : 5}
            barSize={barThickness}
            background={fill ? { fill: "var(--muted)", radius: 8 } : undefined}
            isAnimationActive={false}
          >
            {enriched.map((item) => (
              <Cell
                key={item.category}
                fill="var(--color-amount)"
                className={onSelect ? "cursor-pointer" : undefined}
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

export function CategoryDonutChart({
  items,
  centerLabel = "Total Spent",
  height = 233,
  onSelect,
}: {
  items: DonutCategoryItem[]
  centerLabel?: string
  height?: ChartHeight
  onSelect?: (category: string) => void
}) {
  const nonZero = items.filter((it) => Number(it.amount) > 0)
  if (nonZero.length === 0) {
    return (
      <p className="py-[34px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No expenses recorded for this period yet.
      </p>
    )
  }

  const total = nonZero.reduce((acc, it) => acc + Number(it.amount || 0), 0)
  const top5 = nonZero.slice(0, 5)
  const rest = nonZero.slice(5)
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

  const data = slices.map((slice, idx) => ({
    ...slice,
    fill: DONUT_PALETTE[idx % DONUT_PALETTE.length],
  }))

  const box = chartBoxProps(height)
  const fill = height === "fill"

  return (
    <div
      className={cn(
        "grid items-center gap-[13px] sm:grid-cols-12",
        fill && "h-full min-h-0 gap-[21px]"
      )}
    >
      <div className={cn("sm:col-span-6", fill && "h-full min-h-[260px] lg:min-h-[340px]")}>
        <ChartReveal mode="bloom" className={box.wrapperClass}>
          <ChartContainer config={DONUT_CONFIG} className={box.containerClass} style={box.style}>
            <PieChart>
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    hideLabel
                    formatter={(value, _name, item) => (
                      <div className="flex w-full items-center justify-between gap-[13px]">
                        <span className="text-muted-foreground">
                          {item.payload?.label} ({item.payload?.sharePercent}%)
                        </span>
                        <span className="tabular font-semibold">{fmtIDR(Number(value))}</span>
                      </div>
                    )}
                  />
                }
              />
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
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.category}
                    fill={entry.fill}
                    className={
                      onSelect && entry.category !== "__other__" ? "cursor-pointer" : undefined
                    }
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
                            {fmtCompact(total)}
                          </tspan>
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) + (fill ? 18 : 14)}
                            className={cn(
                              "fill-muted-foreground",
                              fill ? "text-[13px]" : "text-[12px]"
                            )}
                          >
                            {centerLabel}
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

      <div className="divide-y divide-border sm:col-span-6">
        {data.map((slice) => (
          <button
            key={slice.category}
            type="button"
            disabled={!onSelect || slice.category === "__other__"}
            onClick={
              onSelect && slice.category !== "__other__"
                ? () => onSelect(slice.category)
                : undefined
            }
            className="flex w-full items-center justify-between gap-[8px] py-[7px] text-left text-[13px] leading-[21px] disabled:cursor-default"
          >
            <span className="flex min-w-0 items-center gap-[8px]">
              <span
                className="size-[8px] shrink-0 rounded-full"
                style={{ backgroundColor: slice.fill }}
              />
              <span className="truncate font-medium">{slice.label}</span>
            </span>
            <span className="tabular shrink-0 text-muted-foreground">
              {fmtCompact(slice.amount)} · {slice.sharePercent}%
            </span>
          </button>
        ))}
      </div>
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

export function SpendingMixDonutChart({ buckets }: { buckets: MixSliceItem[] }) {
  const total = buckets.reduce((acc, b) => acc + Number(b.amount || 0), 0)
  const nonZero = buckets.filter((b) => b.amount > 0)

  if (nonZero.length === 0) {
    return (
      <p className="py-[21px] text-center text-[13px] leading-[21px] text-muted-foreground">
        No spending breakdown yet.
      </p>
    )
  }

  const data = nonZero.map((b) => ({
    ...b,
    fill: MIX_COLORS[b.id] || "var(--chart-5)",
  }))

  return (
    <ChartReveal mode="bloom" className="h-[195px] w-full min-w-0">
      <ChartContainer config={DONUT_CONFIG} className="aspect-auto h-full w-full min-w-0">
        <PieChart>
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(value, _name, item) => (
                  <div className="flex w-full items-center justify-between gap-[13px]">
                    <span className="text-muted-foreground">
                      {item.payload?.label} ({item.payload?.sharePercent}%)
                    </span>
                    <span className="tabular font-semibold">{fmtIDR(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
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
          >
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} />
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
                        {fmtCompact(total)}
                      </tspan>
                      <tspan
                        x={viewBox.cx}
                        y={(viewBox.cy || 0) + 13}
                        className="fill-muted-foreground text-[11px]"
                      >
                        Total Spend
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
  const rows = [...wallets]
    .sort((a, b) => Number(b.balance || 0) - Number(a.balance || 0))
    .map((w) => ({
      id: w.id,
      name: w.name,
      balance: Number(w.balance || 0),
    }))

  const box = chartBoxProps(height)
  const fill = height === "fill"

  return (
    <div className={cn("space-y-[13px]", fill && "flex h-full min-h-0 flex-col space-y-0 gap-[13px]")}>
      <div className="grid shrink-0 grid-cols-3 gap-[8px] rounded-[13px] border bg-muted/30 p-[10px] text-[13px] leading-[21px]">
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
          <ChartContainer config={BALANCE_CONFIG} className={box.containerClass} style={box.style}>
            <BarChart
              accessibilityLayer
              data={rows}
              layout="vertical"
              margin={{ left: 5, right: 13, top: 5, bottom: 5 }}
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
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    formatter={(value) => (
                      <div className="flex w-full items-center justify-between gap-[13px]">
                        <span className="text-muted-foreground">Balance</span>
                        <span className="tabular font-semibold">{fmtIDR(Number(value))}</span>
                      </div>
                    )}
                  />
                }
              />
              <Bar dataKey="balance" radius={5} barSize={21} isAnimationActive={false}>
                {rows.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={entry.balance >= 0 ? "var(--chart-2)" : "var(--destructive)"}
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
