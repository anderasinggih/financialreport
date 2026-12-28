"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Button } from "@/components/ui/button"
import { ButtonGroup, ButtonGroupText } from "@/components/ui/button-group"
import {
  APPLE_EASE,
  APPLE_EXIT_EASE,
  StaggerGroup,
  StaggerItem,
} from "@/components/MotionPrimitives"
import { GoalsShowcase } from "@/components/GoalsShowcase"
import { NextMonthPlanCard } from "@/components/NextMonthPlanCard"
import {
  AnnualMonthScatterChart,
  BalanceSheetChart,
  buildGrowthSeries,
  CashflowGrowthLineChart,
  CategoryBarChart,
  CategoryDonutChart,
  DailyCumulativeComboChart,
  DonutTopTransactionsList,
  MonthlyExpenseScatterChart,
  SpendVsCountComboChart,
  toTopTxList,
  type CategoryBarItem,
  type DailySeriesPoint,
  type DonutHoverSlice,
  type GrowthSeriesPoint,
  type ScatterExpensePoint,
} from "@/components/ReportCharts"
import { RollingIDR } from "@/components/RollingCurrency"
import {
  buildAnnualEvaluation,
  buildCategoryMovers,
  buildExecutiveNotes,
  buildMonthComparison,
  buildMonthlyEvaluation,
  buildSpendingMix,
  buildWrappedHighlights,
  CHART_HEALTH_RULES,
  evaluateBalanceSheetHealth,
  extractBudgetStatus,
  getSpendingBucketId,
} from "@/lib/analysis"
import { ChartHealthNote } from "@/components/ReportSlides"
import { SpotlightGroup, useSpotlightItem } from "@/components/Spotlight"
import type { DashboardResponse } from "@/lib/api"
import { fmtIDR, formatMonthName } from "@/lib/format"
import { cn } from "cn"
import { useDebouncedHover } from "@/lib/useDebouncedHover"

type TransitionKind = "slide" | "zoom"

interface DeckSlideMeta {
  id: string
  title: string
  kind: TransitionKind
}

const DECK_SLIDES: DeckSlideMeta[] = [
  { id: "intro", title: "Welcome", kind: "slide" },
  { id: "opening-prayer", title: "Opening Prayer", kind: "slide" },
  { id: "monthly-chapter", title: "Monthly Intro", kind: "slide" },
  { id: "monthly-wrapped", title: "Monthly Wrapped", kind: "zoom" },
  { id: "cover", title: "Executive Snapshot", kind: "slide" },
  { id: "zoom-cashflow", title: "Cashflow Growth", kind: "zoom" },
  { id: "monthly-overview", title: "Monthly Breakdown", kind: "slide" },
  { id: "zoom-daily-scatter", title: "Daily Pace & Outliers", kind: "zoom" },
  { id: "zoom-categories", title: "Spending & Movers", kind: "zoom" },
  { id: "annual-chapter", title: "Annual Intro", kind: "slide" },
  { id: "annual-wrapped", title: "Year Wrapped", kind: "zoom" },
  { id: "annual-overview", title: "Annual Summary", kind: "slide" },
  { id: "zoom-annual", title: "Full-Year Trajectory", kind: "zoom" },
  { id: "balance-sheet", title: "Balance Sheet & Top Needs", kind: "slide" },
  { id: "goal-bmw", title: "BMW F90 2014", kind: "zoom" },
  { id: "goal-iphone", title: "iPhone 18 Pro", kind: "zoom" },
  { id: "action-plan", title: "Next Month Plan", kind: "slide" },
  { id: "closing", title: "Closing", kind: "slide" },
]

interface SlideMotionCustom {
  dir: number
  kind: TransitionKind
}

const keynoteVariants = {
  enter: ({ dir, kind }: SlideMotionCustom) =>
    kind === "zoom"
      ? {
          opacity: 0,
          scale: dir >= 0 ? 0.88 : 1.07,
          y: dir >= 0 ? 21 : -21,
        }
      : {
          opacity: 0,
          x: dir >= 0 ? 89 : -89,
          scale: 0.985,
        },
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.85,
      ease: APPLE_EASE,
    },
  },
  exit: ({ dir, kind }: SlideMotionCustom) =>
    kind === "zoom"
      ? {
          opacity: 0,
          scale: dir >= 0 ? 1.04 : 0.92,
          transition: { duration: 0.42, ease: APPLE_EXIT_EASE },
        }
      : {
          opacity: 0,
          x: dir >= 0 ? -55 : 55,
          scale: 0.985,
          transition: { duration: 0.38, ease: APPLE_EXIT_EASE },
        },
}

function KeynoteStat({
  label,
  value,
  sub,
  detail,
  active = false,
  dimmed = false,
  spotlightId,
  onSpotlight,
  tone,
}: {
  label: string
  value: React.ReactNode
  sub?: string
  detail?: string
  active?: boolean
  dimmed?: boolean
  spotlightId?: string
  onSpotlight?: (hovered: boolean) => void
  tone?: "positive" | "negative"
}) {
  const groupItem = useSpotlightItem(spotlightId || label)
  const {
    hovered,
    onEnter: enterStat,
    onLeave: leaveStat,
    clearNow: clearStat,
  } = useDebouncedHover<boolean>(500)
  const isHovered = groupItem ? groupItem.isActive : Boolean(hovered)
  const isDimmed = dimmed || (groupItem ? groupItem.isDimmed : false)
  const caption = isHovered && detail ? detail : sub

  return (
    <div
      className={cn(
        "origin-left cursor-default space-y-[5px] transition-all duration-500 ease-out",
        isDimmed && "scale-[0.98] opacity-20",
        isHovered && "z-10 scale-[1.08]",
        active && "scale-[1.04]"
      )}
      onMouseEnter={() => {
        if (groupItem) groupItem.onEnter()
        else if (detail) enterStat(true)
        onSpotlight?.(true)
      }}
      onMouseLeave={() => {
        if (groupItem) groupItem.onLeave()
        else leaveStat()
        onSpotlight?.(false)
      }}
      onClick={() => {
        if (!detail) return
        if (groupItem) {
          groupItem.onToggle()
          onSpotlight?.(!groupItem.isActive)
        } else if (isHovered) {
          clearStat()
          onSpotlight?.(false)
        } else {
          enterStat(true)
          onSpotlight?.(true)
        }
      }}
    >
      <p className="text-[13px] leading-[21px] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "tabular text-[34px] leading-[34px] font-bold tracking-tight",
          tone === "positive" && "text-emerald-600 dark:text-emerald-400",
          tone === "negative" && "text-red-600 dark:text-red-400"
        )}
      >
        {value}
      </p>
      {caption && (
        <AnimatePresence mode="wait">
          <motion.p
            key={isHovered && detail ? "detail" : "sub"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.24, ease: APPLE_EASE } }}
            exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
            className={cn(
              "text-[13px] leading-[21px]",
              isHovered && detail ? "font-medium text-foreground" : "text-muted-foreground"
            )}
          >
            {caption}
          </motion.p>
        </AnimatePresence>
      )}
    </div>
  )
}

function OpenSpendingMix({
  categories,
  title,
  hoveredId,
  onHoverId,
}: {
  categories: { category: string; amount: number }[]
  title: string
  hoveredId?: string | null
  onHoverId?: (id: string | null) => void
}) {
  const buckets = buildSpendingMix(categories)
  const local = useDebouncedHover<string>(500, onHoverId)
  const activeId = hoveredId !== undefined ? hoveredId : local.hovered
  const enter = (id: string) => {
    local.onEnter(id)
  }
  const leave = () => {
    local.onLeave()
  }
  const bucketColors: Record<string, string> = {
    essentials: "bg-foreground/80",
    food: "bg-emerald-500/80",
    lifestyle: "bg-blue-500/80",
  }

  return (
    <div className="space-y-[13px]" onMouseLeave={leave}>
      <p className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
        {title}
      </p>
      <div className="flex h-[13px] w-full overflow-hidden rounded-[5px] bg-muted">
        {buckets.map((b) =>
          b.sharePercent > 0 ? (
            <motion.div
              key={b.id}
              initial={{ width: 0 }}
              animate={{ width: `${b.sharePercent}%` }}
              transition={{ duration: 1.25, delay: 0.18, ease: APPLE_EASE }}
              onMouseEnter={() => enter(b.id)}
              className={cn(
                bucketColors[b.id],
                "transition-opacity duration-500 ease-out",
                activeId && activeId !== b.id && "opacity-20"
              )}
            />
          ) : null
        )}
      </div>
      <div className="divide-y divide-border/60">
        {buckets.map((b) => {
          const isFocused = activeId === b.id
          const isDimmed = activeId !== null && activeId !== b.id
          return (
            <div
              key={b.id}
              onMouseEnter={() => enter(b.id)}
              className={cn(
                "flex origin-left items-center justify-between py-[8px] text-[13px] leading-[21px] transition-all duration-500 ease-out",
                isDimmed && "opacity-20",
                isFocused && "scale-[1.03] font-semibold text-foreground"
              )}
            >
              <span className="inline-flex items-center gap-[8px] font-medium">
                <span className={cn("size-[8px] rounded-full", bucketColors[b.id])} />
                {b.label}
              </span>
              <span className="tabular text-muted-foreground">
                {fmtIDR(b.amount)} · {b.sharePercent}%
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function OpenBudgetPace({
  data,
  hoveredCat,
  onHoverCat,
}: {
  data: DashboardResponse
  hoveredCat?: string | null
  onHoverCat?: (cat: string | null) => void
}) {
  const { period, overall, items } = extractBudgetStatus(data)
  const rows = overall ? [overall, ...items] : items
  const local = useDebouncedHover<string>(500, onHoverCat)
  const activeCat = hoveredCat !== undefined ? hoveredCat : local.hovered

  return (
    <div className="space-y-[13px]" onMouseLeave={local.onLeave}>
      <div className="flex items-baseline justify-between">
        <p className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
          Month Pace · Day {period.daysElapsed} of {period.totalDays}
        </p>
        <span className="tabular text-[13px] leading-[21px] text-muted-foreground">
          {Math.round(period.percentElapsed)}% elapsed ({period.daysLeft}d left)
        </span>
      </div>
      <div className="h-[8px] w-full overflow-hidden rounded-[5px] bg-muted">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, Math.max(2, period.percentElapsed))}%` }}
          transition={{ duration: 1.25, delay: 0.18, ease: APPLE_EASE }}
          className="h-full rounded-[5px] bg-foreground/70"
        />
      </div>
      {rows.length === 0 ? (
        <p className="text-[13px] leading-[21px] text-muted-foreground">
          No category budget limits set in Worthful yet.
        </p>
      ) : (
        <div className="space-y-[13px]">
          {rows.map((r) => {
            const isFocused = activeCat === r.category
            const isDimmed = activeCat !== null && activeCat !== r.category
            return (
              <div
                key={r.category}
                onMouseEnter={() => local.onEnter(r.category)}
                className={cn(
                  "origin-left space-y-[5px] transition-all duration-500 ease-out",
                  isDimmed && "opacity-20",
                  isFocused && "scale-[1.03]"
                )}
              >
                <div className="flex justify-between text-[13px] leading-[21px]">
                  <span className="font-medium">{r.label}</span>
                  <span className="tabular text-muted-foreground">
                    {fmtIDR(r.spent)} / {fmtIDR(r.limit)} ({r.percentUsed}%)
                  </span>
                </div>
                <div className="h-[8px] w-full overflow-hidden rounded-[5px] bg-muted">
                  <div
                    className={cn(
                      "h-full rounded-[5px]",
                      r.overBudget
                        ? "bg-red-500"
                        : r.percentUsed >= 80
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                    )}
                    style={{ width: `${Math.min(100, r.percentUsed)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function KeynoteDeck({
  data,
  initialSlide = 0,
  isDark,
  onToggleTheme,
  onExit,
}: {
  data: DashboardResponse
  initialSlide?: number
  isDark: boolean
  onToggleTheme: () => void
  onExit: () => void
}) {
  const [index, setIndex] = useState(
    Math.max(0, Math.min(DECK_SLIDES.length - 1, initialSlide))
  )
  const [direction, setDirection] = useState(1)
  const [annualChartTab, setAnnualChartTab] = useState<"growth" | "combo" | "scatter">(
    "growth"
  )
  const {
    hovered: heroHover,
    onEnter: enterHero,
    onLeave: leaveHero,
    clearNow: clearHero,
  } = useDebouncedHover<"netWorth" | "annualNet">(500)
  const {
    hovered: spotKpi,
    onEnter: enterSpotKpi,
    onLeave: leaveSpotKpi,
    clearNow: clearSpotKpi,
  } = useDebouncedHover<string>(500)
  const setSpotKpi = useCallback(
    (val: string | null) => {
      if (val === null) leaveSpotKpi()
      else enterSpotKpi(val)
    },
    [enterSpotKpi, leaveSpotKpi]
  )
  const [hoveredMonthSlice, setHoveredMonthSlice] = useState<DonutHoverSlice | null>(null)
  const [hoveredYearSlice, setHoveredYearSlice] = useState<DonutHoverSlice | null>(null)
  const [hoveredCashflow, setHoveredCashflow] = useState<GrowthSeriesPoint | null>(null)
  const [hoveredAnnual, setHoveredAnnual] = useState<GrowthSeriesPoint | null>(null)
  const [hoveredDaily, setHoveredDaily] = useState<DailySeriesPoint | null>(null)
  const [hoveredScatter, setHoveredScatter] = useState<ScatterExpensePoint | null>(null)
  const [hoveredCatBar, setHoveredCatBar] = useState<CategoryBarItem | null>(null)
  const [monthWrappedStat, setMonthWrappedStat] = useState<string | null>(null)
  const [yearWrappedStat, setYearWrappedStat] = useState<string | null>(null)
  const [monthlySpotKpi, setMonthlySpotKpi] = useState<string | null>(null)
  const [hoveredMixId, setHoveredMixId] = useState<string | null>(null)
  const [hoveredBudgetCat, setHoveredBudgetCat] = useState<string | null>(null)
  const [hoveredOutlierId, setHoveredOutlierId] = useState<string | null>(null)

  const goTo = useCallback(
    (nextIdx: number) => {
      clearHero()
      clearSpotKpi()
      setHoveredMonthSlice(null)
      setHoveredYearSlice(null)
      setHoveredCashflow(null)
      setHoveredAnnual(null)
      setHoveredDaily(null)
      setHoveredScatter(null)
      setHoveredCatBar(null)
      setMonthWrappedStat(null)
      setYearWrappedStat(null)
      setMonthlySpotKpi(null)
      setHoveredMixId(null)
      setHoveredBudgetCat(null)
      setHoveredOutlierId(null)
      setIndex((curr) => {
      const clamped = Math.max(0, Math.min(DECK_SLIDES.length - 1, nextIdx))
      if (clamped === curr) return curr
      setDirection(clamped > curr ? 1 : -1)
      return clamped
    })
  }, [clearHero, clearSpotKpi])

  const goNext = useCallback(() => goTo(index + 1), [goTo, index])
  const goPrev = useCallback(() => goTo(index - 1), [goTo, index])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest("input, textarea, select")) return

      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault()
        goNext()
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault()
        goPrev()
      } else if (e.key === "Escape") {
        onExit()
      } else if (e.key >= "1" && e.key <= "9") {
        goTo(Number(e.key) - 1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [goNext, goPrev, goTo, onExit])

  const mEval = useMemo(() => buildMonthlyEvaluation(data), [data])
  const cmp = useMemo(() => buildMonthComparison(data), [data])
  const prevShort = cmp.previousMonth
    ? formatMonthName(cmp.previousMonth).slice(0, 3)
    : "prev"
  const execNotes = useMemo(() => buildExecutiveNotes(data), [data])
  const annual = useMemo(() => buildAnnualEvaluation(data), [data])
  const movers = useMemo(() => buildCategoryMovers(data), [data])
  const wrapped = useMemo(() => buildWrappedHighlights(data), [data])
  const balanceHealth = useMemo(() => evaluateBalanceSheetHealth(data), [data])
  const annualSavingRate =
    annual.income > 0 ? Math.round((annual.net / annual.income) * 100) : null
  const recent6 = useMemo(
    () =>
      [...(data.monthlyBreakdowns || [])]
        .sort((a, b) => a.month.localeCompare(b.month))
        .slice(-6),
    [data.monthlyBreakdowns]
  )
  const recent6Stats = useMemo(() => {
    const s = buildGrowthSeries(recent6)
    const inc = s.reduce((a, b) => a + b.income, 0)
    const spd = s.reduce((a, b) => a + b.spending, 0)
    return { inc, spd, net: inc - spd }
  }, [recent6])

  const monthTxs = useMemo(
    () => data.selectedMonthSummary.transactions || [],
    [data.selectedMonthSummary.transactions]
  )
  const top3Outliers = useMemo(
    () =>
      monthTxs
        .filter((t) => t.type === "expense" && !t.excludedFromReports)
        .sort((a, b) => Number(b.amount) - Number(a.amount))
        .slice(0, 3),
    [monthTxs]
  )

  const {
    hovered: hoveredAnnualPriority,
    onEnter: enterPriority,
    onLeave: leavePriority,
  } = useDebouncedHover<string>(500)
  const {
    hovered: hoveredMover,
    onEnter: enterMover,
    onLeave: leaveMover,
  } = useDebouncedHover<string>(500)
  const breakdown = data.selectedBreakdown
  const catChartData = useMemo(
    () =>
      (breakdown.categories || []).slice(0, 8).map((c) => ({
        category: c.category,
        label: c.categoryLabel || c.category,
        amount: Number(c.amount || 0),
        sharePercent: Number(c.sharePercent || 0),
      })),
    [breakdown.categories]
  )
  const topAnnualCats = useMemo(
    () =>
      annual.topCategories.slice(0, 5).map((c) => ({
        category: c.category,
        label: c.categoryLabel,
        amount: Number(c.amount || 0),
        sharePercent: Number(c.sharePercent || 0),
      })),
    [annual.topCategories]
  )
  const wallets = data.wallets.wallets || []
  const currentMeta = DECK_SLIDES[index]
  const progressPct = ((index + 1) / DECK_SLIDES.length) * 100

  return (
    <div className="relative flex min-h-dvh w-full flex-col overflow-x-hidden bg-background text-foreground lg:h-dvh lg:overflow-hidden">
      {/* Hairline Keynote top progress */}
      <div className="fixed inset-x-0 top-0 z-50 h-[2px] bg-border/40">
        <motion.div
          className="h-full bg-foreground"
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.72, ease: APPLE_EASE }}
        />
      </div>

      {/* Full-Viewport Open Canvas Stage (Zero Card Containers, Zero Dead Space) */}
      <div
        className={cn(
          "flex flex-1 flex-col",
          currentMeta.id === "goal-bmw" || currentMeta.id === "goal-iphone"
            ? "relative overflow-hidden p-0"
            : "overflow-y-auto px-[21px] pt-[21px] pb-[89px] sm:px-[34px] sm:pt-[34px] lg:px-[55px]"
        )}
      >
        <AnimatePresence
          mode="wait"
          custom={{ dir: direction, kind: currentMeta.kind }}
        >
          <motion.div
            key={currentMeta.id}
            custom={{ dir: direction, kind: currentMeta.kind }}
            variants={keynoteVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className="flex flex-1 flex-col justify-between gap-[21px]"
          >
            {/* INTRO / OPENING TITLE */}
            {currentMeta.id === "intro" && (
              <StaggerGroup className="my-auto flex flex-col items-center justify-center space-y-[21px] text-center">
                <StaggerItem>
                  <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                    {formatMonthName(data.activeMonth)} · Monthly &amp; Annual Review
                  </p>
                </StaggerItem>
                <StaggerItem>
                  <h1 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]">
                    Anderasinggih
                  </h1>
                </StaggerItem>
                <StaggerItem>
                  <p className="text-[21px] leading-[34px] font-normal text-muted-foreground lg:text-[34px] lg:leading-[34px]">
                    Financial Report
                  </p>
                </StaggerItem>
                <StaggerItem>
                  <p className="pt-[21px] text-[13px] leading-[21px] text-muted-foreground">
                    Live Worthful Records · As of {data.summary.asOfDate || "-"}
                  </p>
                </StaggerItem>
              </StaggerGroup>
            )}

            {/* OPENING PRAYER (BISMILLAH & DU'A FOR BARAKAH WEALTH) */}
            {currentMeta.id === "opening-prayer" && (
              <StaggerGroup className="my-auto mx-auto flex max-w-3xl flex-col items-center justify-center space-y-[34px] text-center">
                <StaggerItem>
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-[34px] leading-[55px] font-medium tracking-normal lg:text-[55px] lg:leading-[89px]"
                  >
                    بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                  </p>
                </StaggerItem>

                <StaggerItem className="w-[55px] border-t border-border/80" >
                  <span className="sr-only">Divider</span>
                </StaggerItem>

                <StaggerItem className="space-y-[21px]">
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-[21px] leading-[34px] text-foreground/90 lg:text-[34px] lg:leading-[55px]"
                  >
                    اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا
                  </p>
                  <p className="mx-auto max-w-2xl text-[13px] leading-[21px] text-muted-foreground lg:text-[21px] lg:leading-[34px]">
                    &ldquo;O Allah, we ask You for beneficial knowledge, pure and blessed provision, and deeds that are accepted.&rdquo;
                  </p>
                </StaggerItem>

                <StaggerItem>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    May every rupiah earned and spent bring barakah, wisdom, and peace to our home.
                  </p>
                </StaggerItem>
              </StaggerGroup>
            )}

            {/* PART 01: MONTHLY REVIEW CHAPTER INTRO */}
            {currentMeta.id === "monthly-chapter" && (
              <StaggerGroup className="my-auto mx-auto flex max-w-3xl flex-col items-center justify-center space-y-[21px] text-center">
                <StaggerItem>
                  <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                    Part 01 · Monthly Review
                  </p>
                </StaggerItem>
                <StaggerItem>
                  <h2 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]">
                    {formatMonthName(data.activeMonth)}
                  </h2>
                </StaggerItem>
                <StaggerItem className="w-[55px] border-t border-border/80">
                  <span className="sr-only">Divider</span>
                </StaggerItem>
                <StaggerItem>
                  <p className="mx-auto max-w-xl text-[13px] leading-[21px] text-muted-foreground sm:text-[21px] sm:leading-[34px]">
                    First, let&apos;s look at this month&apos;s spending rhythm, top categories, and biggest purchases across {breakdown.transactionCount || 0} expenses.
                  </p>
                </StaggerItem>
              </StaggerGroup>
            )}

            {/* MONTHLY WRAPPED HIGHLIGHTS */}
            {currentMeta.id === "monthly-wrapped" && (
              <>
                <div
                  className={cn(
                    "flex flex-wrap items-end justify-between gap-[21px] transition-opacity duration-500 ease-out",
                    hoveredMonthSlice && "pointer-events-none opacity-0"
                  )}
                >
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                      {formatMonthName(data.activeMonth)} · Monthly Wrapped
                    </p>
                    <h2 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]">
                      {wrapped.topCategory
                        ? `${wrapped.topCategory.label} led at ${wrapped.topCategory.sharePercent}%.`
                        : `Your ${formatMonthName(data.activeMonth)} Story`}
                    </h2>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {wrapped.topCategory
                        ? `${fmtIDR(wrapped.topCategory.amount)} across ${wrapped.topCategory.count} transactions · Saving rate ${cmp.byKey.savingRate.current}% (${cmp.byKey.savingRate.verdict})`
                        : `Real highlights from ${formatMonthName(data.activeMonth)} Worthful activity`}
                    </p>
                  </div>

                  <SpotlightGroup className="flex flex-wrap gap-[34px]">
                    <KeynoteStat
                      label="Money In"
                      value={<RollingIDR value={mEval.income} />}
                      detail={`Prev ${prevShort}: ${fmtIDR(cmp.byKey.income.previous)}`}
                      tone="positive"
                    />
                    <KeynoteStat
                      label="Money Out"
                      value={<RollingIDR value={mEval.spending} />}
                      detail={`Avg ${fmtIDR(mEval.dailyAvg)}/day · ${breakdown.transactionCount || 0}x`}
                    />
                    <KeynoteStat
                      label="Net Balance"
                      value={<RollingIDR value={mEval.net} signed />}
                      detail={`Saving rate ${cmp.byKey.savingRate.current}%`}
                      tone={mEval.net >= 0 ? "positive" : "negative"}
                    />
                  </SpotlightGroup>
                </div>

                <div
                  className={cn(
                    "grid min-h-[280px] flex-1 items-center gap-[34px] border-t pt-[21px] transition-colors duration-500 ease-out lg:grid-cols-12",
                    hoveredMonthSlice ? "border-transparent" : "border-border/60"
                  )}
                >
                  <div className="flex h-full min-h-0 min-w-0 flex-col justify-center lg:col-span-5">
                    <AnimatePresence mode="wait">
                      {monthWrappedStat ? (
                        <motion.div
                          key={`mwrap-left-${monthWrappedStat}`}
                          initial={{ opacity: 0, x: -16 }}
                          animate={{ opacity: 1, x: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, x: 10, transition: { duration: 0.24, ease: APPLE_EXIT_EASE } }}
                          className="pointer-events-none w-full space-y-[13px]"
                        >
                          <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                            {monthWrappedStat === "repeat"
                              ? "#1 Repeat Purchase Spotlight"
                              : monthWrappedStat === "largest"
                              ? "Single Largest Buy Spotlight"
                              : monthWrappedStat === "account"
                              ? "Primary Account Spotlight"
                              : "Zero-Spend Days Spotlight"}
                          </p>
                          <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]">
                            {monthWrappedStat === "repeat" && wrapped.topRepeatItem ? (
                              <RollingIDR value={wrapped.topRepeatItem.totalAmount} fast />
                            ) : monthWrappedStat === "largest" && wrapped.biggestSingleBuy ? (
                              <RollingIDR value={wrapped.biggestSingleBuy.amount} fast />
                            ) : monthWrappedStat === "account" && wrapped.topWallet ? (
                              <RollingIDR value={wrapped.topWallet.totalAmount} fast />
                            ) : (
                              `${wrapped.zeroSpendDays} Days`
                            )}
                          </p>
                          <p className="text-[16px] leading-[26px] font-medium text-muted-foreground sm:text-[21px] sm:leading-[29px]">
                            {monthWrappedStat === "repeat" && wrapped.topRepeatItem
                              ? `${wrapped.topRepeatItem.label} · ${wrapped.topRepeatItem.count}x purchases · Avg ${fmtIDR(Math.round(wrapped.topRepeatItem.totalAmount / Math.max(1, wrapped.topRepeatItem.count)))}`
                              : monthWrappedStat === "largest" && wrapped.biggestSingleBuy
                              ? `${wrapped.biggestSingleBuy.label} · ${wrapped.biggestSingleBuy.date}${mEval.spending > 0 ? ` · ${Math.round((wrapped.biggestSingleBuy.amount / mEval.spending) * 100)}% of month` : ""}`
                              : monthWrappedStat === "account" && wrapped.topWallet
                              ? `${wrapped.topWallet.name} · ${wrapped.topWallet.sharePercent}% share across ${wrapped.topWallet.count}x swipes`
                              : `${wrapped.trackedDays - wrapped.zeroSpendDays} active spend days out of ${wrapped.trackedDays} tracked`}
                          </p>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="mwrap-donut"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                          className="flex h-full min-h-0 flex-col justify-center"
                        >
                          <p
                            className={cn(
                              "mb-[8px] text-[13px] leading-[21px] font-semibold text-muted-foreground transition-opacity duration-500 ease-out",
                              hoveredMonthSlice && "opacity-0"
                            )}
                          >
                            Spending Share ({formatMonthName(data.activeMonth)})
                          </p>
                          <div className="min-h-0 flex-1">
                            <CategoryDonutChart
                              items={catChartData}
                              centerLabel={formatMonthName(data.activeMonth).slice(0, 3)}
                              height="fill"
                              hideSidePanel
                              transactions={monthTxs}
                              onHoverSlice={setHoveredMonthSlice}
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="flex min-h-[260px] min-w-0 flex-col justify-center lg:col-span-7">
                    <AnimatePresence mode="wait">
                      {hoveredMonthSlice ? (
                        <motion.div
                          key="month-donut-spot"
                          initial={{ opacity: 0, x: 18 }}
                          animate={{ opacity: 1, x: 0, transition: { duration: 0.42, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, x: -12, transition: { duration: 0.35, ease: APPLE_EXIT_EASE } }}
                          className="w-full space-y-[13px]"
                        >
                          <div className="flex items-center gap-[13px]">
                            <span
                              className="size-[13px] shrink-0 rounded-full"
                              style={{ backgroundColor: hoveredMonthSlice.fill }}
                            />
                            <span className="text-[21px] leading-[29px] font-medium text-muted-foreground sm:text-[34px] sm:leading-[34px]">
                              {hoveredMonthSlice.label}
                            </span>
                          </div>
                          <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]">
                            <RollingIDR value={hoveredMonthSlice.amount} fast />
                          </p>
                          <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground sm:text-[34px] sm:leading-[42px]">
                            {hoveredMonthSlice.sharePercent}%{" "}
                            <span className="text-[13px] font-normal sm:text-[21px]">
                              of {formatMonthName(data.activeMonth)} spending
                            </span>
                          </p>
                          <DonutTopTransactionsList
                            transactions={hoveredMonthSlice.topTransactions}
                            showCategory={hoveredMonthSlice.category === "__other__"}
                            large
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key="month-wrapped-stats"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1, transition: { duration: 0.45, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, transition: { duration: 0.25, ease: APPLE_EXIT_EASE } }}
                        >
                          <SpotlightGroup onActiveChange={setMonthWrappedStat}>
                            <StaggerGroup className="grid gap-[34px] sm:grid-cols-2">
                              <StaggerItem>
                                <KeynoteStat
                                  spotlightId="repeat"
                                  label="#1 Repeat Purchase"
                                  value={wrapped.topRepeatItem ? `${wrapped.topRepeatItem.count}x` : "-"}
                                  sub={
                                    wrapped.topRepeatItem
                                      ? `${wrapped.topRepeatItem.label} · Total ${fmtIDR(wrapped.topRepeatItem.totalAmount)}`
                                      : "No repeated note recorded"
                                  }
                                />
                              </StaggerItem>
                              <StaggerItem>
                                <KeynoteStat
                                  spotlightId="largest"
                                  label="Single Largest Buy"
                                  value={
                                    wrapped.biggestSingleBuy ? (
                                      <RollingIDR value={wrapped.biggestSingleBuy.amount} />
                                    ) : (
                                      "-"
                                    )
                                  }
                                  sub={
                                    wrapped.biggestSingleBuy
                                      ? `${wrapped.biggestSingleBuy.label} · ${wrapped.biggestSingleBuy.date}`
                                      : "No expenses recorded"
                                  }
                                />
                              </StaggerItem>
                              <StaggerItem>
                                <KeynoteStat
                                  spotlightId="account"
                                  label="Primary Account"
                                  value={wrapped.topWallet ? `${wrapped.topWallet.sharePercent}%` : "-"}
                                  sub={
                                    wrapped.topWallet
                                      ? `${wrapped.topWallet.name} · ${wrapped.topWallet.count}x (${fmtIDR(wrapped.topWallet.totalAmount)})`
                                      : "No account activity"
                                  }
                                />
                              </StaggerItem>
                              <StaggerItem>
                                <KeynoteStat
                                  spotlightId="zerodays"
                                  label="Zero-Spend Days"
                                  value={`${wrapped.zeroSpendDays} / ${wrapped.trackedDays}`}
                                  sub="Days with zero living expenses"
                                  tone="positive"
                                />
                              </StaggerItem>
                            </StaggerGroup>
                          </SpotlightGroup>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div
                  className={cn(
                    "grid gap-[21px] border-t border-border/60 pt-[21px] transition-opacity duration-500 ease-out sm:grid-cols-2 lg:grid-cols-4",
                    hoveredMonthSlice && "pointer-events-none opacity-0"
                  )}
                >
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      Daily Average
                    </p>
                    <p className="tabular text-[21px] leading-[29px] font-bold">
                      {fmtIDR(mEval.dailyAvg)}
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      Across {breakdown.transactionCount || 0} expenses
                    </p>
                  </div>
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      Weekday vs Weekend
                    </p>
                    <p className="tabular text-[21px] leading-[29px] font-bold">
                      {wrapped.weekdayPercent}% / {wrapped.weekendPercent}%
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {fmtIDR(wrapped.weekdaySpend)} Mon–Fri · {fmtIDR(wrapped.weekendSpend)} Sat–Sun
                    </p>
                  </div>
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      vs {prevShort} Spending
                    </p>
                    <p
                      className={cn(
                        "tabular text-[21px] leading-[29px] font-bold",
                        cmp.byKey.spending.better === true &&
                          "text-emerald-600 dark:text-emerald-400",
                        cmp.byKey.spending.better === false &&
                          "text-red-600 dark:text-red-400"
                      )}
                    >
                      {cmp.byKey.spending.verdict}
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {cmp.byKey.spending.percentChange !== null
                        ? `${cmp.byKey.spending.delta >= 0 ? "+" : ""}${cmp.byKey.spending.percentChange}% (${fmtIDR(Math.abs(cmp.byKey.spending.delta))})`
                        : "First comparison month"}
                    </p>
                  </div>
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      Balance Health
                    </p>
                    <p
                      className={cn(
                        "text-[21px] leading-[29px] font-bold",
                        balanceHealth.status === "healthy"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      )}
                    >
                      {balanceHealth.status === "healthy" ? "Healthy" : "Watch"}
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {balanceHealth.positiveCount} positive · {balanceHealth.negativeCount} negative accounts
                    </p>
                  </div>
                </div>
              </>
            )}

            {/* PART 02: ANNUAL REVIEW CHAPTER INTRO */}
            {currentMeta.id === "annual-chapter" && (
              <StaggerGroup className="my-auto mx-auto flex max-w-3xl flex-col items-center justify-center space-y-[21px] text-center">
                <StaggerItem>
                  <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                    Part 02 · Annual Review
                  </p>
                </StaggerItem>
                <StaggerItem>
                  <h2 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]">
                    {data.activeYear}
                  </h2>
                </StaggerItem>
                <StaggerItem className="w-[55px] border-t border-border/80">
                  <span className="sr-only">Divider</span>
                </StaggerItem>
                <StaggerItem>
                  <p className="mx-auto max-w-xl text-[13px] leading-[21px] text-muted-foreground sm:text-[21px] sm:leading-[34px]">
                    Now zooming out to the big picture across {wrapped.activeMonthsCount} active months and {annual.totalTx} counted transactions.
                  </p>
                </StaggerItem>
              </StaggerGroup>
            )}

            {/* YEAR WRAPPED HIGHLIGHTS */}
            {currentMeta.id === "annual-wrapped" && (
              <>
                <div
                  className={cn(
                    "flex flex-wrap items-end justify-between gap-[21px] transition-opacity duration-500 ease-out",
                    hoveredYearSlice && "pointer-events-none opacity-0"
                  )}
                >
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                      {data.activeYear} · Year in Review Wrapped
                    </p>
                    <h2 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]">
                      {wrapped.surplusMonths} of {wrapped.activeMonthsCount} months ended in surplus.
                    </h2>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      Full-year net balance{" "}
                      <span className="font-semibold text-foreground">
                        {fmtIDR(annual.net)}
                      </span>{" "}
                      across {annual.totalTx} counted transactions
                    </p>
                  </div>

                  <SpotlightGroup className="flex flex-wrap gap-[34px]">
                    <KeynoteStat
                      label={`${data.activeYear} Income`}
                      value={<RollingIDR value={annual.income} />}
                      detail={`${wrapped.surplusMonths} of ${wrapped.activeMonthsCount} months in surplus`}
                      tone="positive"
                    />
                    <KeynoteStat
                      label={`${data.activeYear} Spent`}
                      value={<RollingIDR value={annual.spending} />}
                      detail={`${annual.totalTx} total transactions`}
                    />
                    <KeynoteStat
                      label="Monthly Avg"
                      value={<RollingIDR value={annual.avgMonthly} />}
                      detail={`Annual net: ${fmtIDR(annual.net)}`}
                    />
                  </SpotlightGroup>
                </div>

                <div
                  className={cn(
                    "grid min-h-[280px] flex-1 items-center gap-[34px] border-t pt-[21px] transition-colors duration-500 ease-out lg:grid-cols-12",
                    hoveredYearSlice ? "border-transparent" : "border-border/60"
                  )}
                >
                  <div className="flex h-full min-h-0 min-w-0 flex-col justify-center lg:col-span-5">
                    {(() => {
                      const priorityCat = hoveredAnnualPriority
                        ? wrapped.topAnnualCategories.find(
                            (c) => c.category === hoveredAnnualPriority
                          )
                        : null
                      const spotLeft = yearWrappedStat || (priorityCat ? "priority" : null)
                      const catTopTxs = priorityCat
                        ? (data.annualTopByCategory?.[priorityCat.category] || []).slice(0, 3)
                        : []
                      return (
                        <AnimatePresence mode="wait">
                          {spotLeft ? (
                            <motion.div
                              key={`ywrap-left-${spotLeft}-${priorityCat?.category || ""}`}
                              initial={{ opacity: 0, x: -16 }}
                              animate={{ opacity: 1, x: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
                              exit={{ opacity: 0, x: 10, transition: { duration: 0.24, ease: APPLE_EXIT_EASE } }}
                              className="pointer-events-none w-full space-y-[13px]"
                            >
                              <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                                {spotLeft === "peak"
                                  ? "Heaviest Month Spotlight"
                                  : spotLeft === "calmest"
                                  ? "Lightest Month Spotlight"
                                  : `${priorityCat?.label} · ${data.activeYear}`}
                              </p>
                              <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]">
                                {spotLeft === "peak" && wrapped.peakMonth ? (
                                  <RollingIDR value={wrapped.peakMonth.total} fast />
                                ) : spotLeft === "calmest" && wrapped.calmestMonth ? (
                                  <RollingIDR value={wrapped.calmestMonth.total} fast />
                                ) : priorityCat ? (
                                  <RollingIDR value={priorityCat.amount} fast />
                                ) : (
                                  "-"
                                )}
                              </p>
                              <p className="text-[16px] leading-[26px] font-medium text-muted-foreground sm:text-[21px] sm:leading-[29px]">
                                {spotLeft === "peak" && wrapped.peakMonth
                                  ? `${formatMonthName(wrapped.peakMonth.month)} · ${annual.spending > 0 ? `${Math.round((wrapped.peakMonth.total / annual.spending) * 100)}% of ${data.activeYear} spend` : ""}`
                                  : spotLeft === "calmest" && wrapped.calmestMonth
                                  ? `${formatMonthName(wrapped.calmestMonth.month)} · ${annual.spending > 0 ? `${Math.round((wrapped.calmestMonth.total / annual.spending) * 100)}% of ${data.activeYear} spend` : ""}`
                                  : priorityCat
                                  ? `${priorityCat.sharePercent}% of ${data.activeYear} spend · ${priorityCat.count}x`
                                  : ""}
                              </p>
                              {catTopTxs.length > 0 && (
                                <DonutTopTransactionsList transactions={catTopTxs} large />
                              )}
                            </motion.div>
                          ) : (
                            <motion.div
                              key="ywrap-donut"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                              exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                              className="flex h-full min-h-0 flex-col justify-center"
                            >
                              <p
                                className={cn(
                                  "mb-[8px] text-[13px] leading-[21px] font-semibold text-muted-foreground transition-opacity duration-500 ease-out",
                                  hoveredYearSlice && "opacity-0"
                                )}
                              >
                                {data.activeYear} Spending Share (Top Categories)
                              </p>
                              <div className="min-h-0 flex-1">
                                <CategoryDonutChart
                                  items={wrapped.topAnnualCategories}
                                  centerLabel={`${data.activeYear} Spend`}
                                  height="fill"
                                  hideSidePanel
                                  topByCategory={data.annualTopByCategory}
                                  onHoverSlice={setHoveredYearSlice}
                                />
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      )
                    })()}
                  </div>

                  <div className="flex min-h-[260px] min-w-0 flex-col justify-center lg:col-span-7">
                    <AnimatePresence mode="wait">
                      {hoveredYearSlice ? (
                        <motion.div
                          key="year-donut-spot"
                          initial={{ opacity: 0, x: 18 }}
                          animate={{ opacity: 1, x: 0, transition: { duration: 0.42, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, x: -12, transition: { duration: 0.35, ease: APPLE_EXIT_EASE } }}
                          className="w-full space-y-[13px]"
                        >
                          <div className="flex items-center gap-[13px]">
                            <span
                              className="size-[13px] shrink-0 rounded-full"
                              style={{ backgroundColor: hoveredYearSlice.fill }}
                            />
                            <span className="text-[21px] leading-[29px] font-medium text-muted-foreground sm:text-[34px] sm:leading-[34px]">
                              {hoveredYearSlice.label}
                            </span>
                          </div>
                          <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]">
                            <RollingIDR value={hoveredYearSlice.amount} fast />
                          </p>
                          <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground sm:text-[34px] sm:leading-[42px]">
                            {hoveredYearSlice.sharePercent}%{" "}
                            <span className="text-[13px] font-normal sm:text-[21px]">
                              of {data.activeYear} spending
                            </span>
                          </p>
                          <DonutTopTransactionsList
                            transactions={hoveredYearSlice.topTransactions}
                            showCategory={hoveredYearSlice.category === "__other__"}
                            large
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key="year-wrapped-stats"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1, transition: { duration: 0.45, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, transition: { duration: 0.25, ease: APPLE_EXIT_EASE } }}
                          className="space-y-[21px]"
                        >
                        <SpotlightGroup onActiveChange={setYearWrappedStat}>
                          <StaggerGroup className="grid gap-[21px] sm:grid-cols-2">
                            <StaggerItem>
                              <KeynoteStat
                                spotlightId="peak"
                                label="Heaviest Month"
                                value={
                                  wrapped.peakMonth
                                    ? formatMonthName(wrapped.peakMonth.month)
                                    : "-"
                                }
                                sub={wrapped.peakMonth ? fmtIDR(wrapped.peakMonth.total) : "-"}
                              />
                            </StaggerItem>
                            <StaggerItem>
                              <KeynoteStat
                                spotlightId="calmest"
                                label="Lightest Month"
                                value={
                                  wrapped.calmestMonth
                                    ? formatMonthName(wrapped.calmestMonth.month)
                                    : "-"
                                }
                                sub={
                                  wrapped.calmestMonth ? fmtIDR(wrapped.calmestMonth.total) : "-"
                                }
                                tone="positive"
                              />
                            </StaggerItem>
                          </StaggerGroup>
                        </SpotlightGroup>

                        <div className="space-y-[13px] border-t border-border/60 pt-[13px]" onMouseLeave={leavePriority}>
                          <p className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                            Top 5 Priorities of {data.activeYear}
                          </p>
                          <div className="space-y-[10px]">
                            {wrapped.topAnnualCategories.slice(0, 5).map((cat, idx) => {
                              const isFocused = hoveredAnnualPriority === cat.category
                              const isDimmed =
                                hoveredAnnualPriority !== null && hoveredAnnualPriority !== cat.category
                              return (
                                <div
                                  key={cat.category}
                                  onMouseEnter={() => enterPriority(cat.category)}
                                  className={cn(
                                    "origin-left space-y-[5px] transition-all duration-500 ease-out",
                                    isDimmed && "opacity-20",
                                    isFocused && "scale-[1.03]"
                                  )}
                                >
                                  <div className="flex items-center justify-between text-[13px] leading-[21px]">
                                    <span className="font-medium">
                                      #{idx + 1} {cat.label}
                                    </span>
                                    <span className="tabular text-muted-foreground">
                                      {isFocused ? <RollingIDR value={cat.amount} fast /> : fmtIDR(cat.amount)}{" "}
                                      · {cat.sharePercent}% ({cat.count}x)
                                    </span>
                                  </div>
                                  <div className="h-[5px] w-full overflow-hidden rounded-[5px] bg-muted">
                                    <div
                                      className="h-full rounded-[5px] bg-foreground/75"
                                      style={{
                                        width: `${Math.min(100, Math.max(4, cat.sharePercent))}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div
                  className={cn(
                    "grid gap-[21px] border-t border-border/60 pt-[21px] transition-opacity duration-500 ease-out sm:grid-cols-2 lg:grid-cols-4",
                    hoveredYearSlice && "pointer-events-none opacity-0"
                  )}
                >
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      Annual Saving Rate
                    </p>
                    <p
                      className={cn(
                        "tabular text-[21px] leading-[29px] font-bold",
                        (annualSavingRate ?? 0) >= 20
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-foreground"
                      )}
                    >
                      {annualSavingRate != null ? `${annualSavingRate}%` : "-"}
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      Target benchmark: 20%+ saved
                    </p>
                  </div>
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      Top Category Share
                    </p>
                    <p className="truncate text-[21px] leading-[29px] font-bold">
                      {wrapped.topAnnualCategories[0]?.label || "-"}
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {wrapped.topAnnualCategories[0]
                        ? `${wrapped.topAnnualCategories[0].sharePercent}% of total ${data.activeYear} spend`
                        : "-"}
                    </p>
                  </div>
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      Peak vs Calmest Gap
                    </p>
                    <p className="tabular text-[21px] leading-[29px] font-bold">
                      {wrapped.peakMonth && wrapped.calmestMonth && wrapped.calmestMonth.total > 0
                        ? `${(wrapped.peakMonth.total / wrapped.calmestMonth.total).toFixed(1)}x`
                        : "-"}
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {wrapped.peakMonth && wrapped.calmestMonth
                        ? `${fmtIDR(wrapped.peakMonth.total - wrapped.calmestMonth.total)} swing`
                        : "-"}
                    </p>
                  </div>
                  <div className="space-y-[5px]">
                    <p className="text-[13px] leading-[21px] font-semibold">
                      Net Worth Position
                    </p>
                    <p className="tabular text-[21px] leading-[29px] font-bold text-emerald-600 dark:text-emerald-400">
                      {fmtIDR(balanceHealth.netWorth)}
                    </p>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {balanceHealth.badge}
                    </p>
                  </div>
                </div>
              </>
            )}

            {/* COVER / EXECUTIVE SNAPSHOT */}
            {currentMeta.id === "cover" && (
              <>
                <div
                  className={cn(
                    "origin-left space-y-[13px] transition-all duration-500 ease-out",
                    spotKpi && "pointer-events-none opacity-0",
                    heroHover === "netWorth" && "scale-[1.04]"
                  )}
                  onMouseEnter={() => enterHero("netWorth")}
                  onMouseLeave={leaveHero}
                  onClick={() => (heroHover === "netWorth" ? clearHero() : enterHero("netWorth"))}
                >
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Anderasinggih Financial Report · {formatMonthName(data.activeMonth)}
                  </p>
                  <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]">
                    <RollingIDR value={data.summary.netWorth} />
                  </p>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Net Worth across all accounts · As of {data.summary.asOfDate || "-"}
                  </p>
                </div>

                <AnimatePresence mode="wait">
                {heroHover === "netWorth" ? (
                  <motion.div
                    key="cover-hero-spot"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
                    exit={{ opacity: 0, y: -8, transition: { duration: 0.24, ease: APPLE_EXIT_EASE } }}
                    className="pointer-events-none flex flex-1 flex-col justify-center space-y-[13px]"
                  >
                    <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                      Balance Sheet Spotlight
                    </p>
                    <p className="tabular text-[21px] leading-[34px] font-bold sm:text-[34px] sm:leading-[44px] lg:text-[55px] lg:leading-[64px]">
                      Assets {fmtIDR(balanceHealth.assets)} − Debt {fmtIDR(balanceHealth.liabilities)}
                    </p>
                    <p className="text-[21px] leading-[29px] text-muted-foreground">
                      {balanceHealth.badge} · {balanceHealth.positiveCount} positive accounts
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="cover-kpis"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                    exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                    className="flex flex-1 flex-col justify-between gap-[21px]"
                  >
                    <StaggerGroup
                      className={cn(
                        "grid gap-[34px] border-t pt-[34px] transition-colors duration-500 ease-out sm:grid-cols-3",
                        spotKpi ? "border-transparent" : "border-border/60"
                      )}
                    >
                      <StaggerItem>
                        <KeynoteStat
                          label="Money In"
                          value={<RollingIDR value={mEval.income} />}
                          sub={
                            cmp.byKey.income.percentChange !== null
                              ? `${cmp.byKey.income.delta >= 0 ? "+" : ""}${cmp.byKey.income.percentChange}% vs ${prevShort} · ${cmp.byKey.income.verdict}`
                              : formatMonthName(data.activeMonth)
                          }
                          detail={`Prev ${prevShort}: ${fmtIDR(cmp.byKey.income.previous)}`}
                          dimmed={Boolean(spotKpi && spotKpi !== "in")}
                          onSpotlight={(h) => setSpotKpi(h ? "in" : null)}
                          tone="positive"
                        />
                      </StaggerItem>
                      <StaggerItem>
                        <KeynoteStat
                          label="Money Out"
                          value={<RollingIDR value={mEval.spending} />}
                          sub={
                            cmp.byKey.spending.percentChange !== null
                              ? `${cmp.byKey.spending.delta >= 0 ? "+" : ""}${cmp.byKey.spending.percentChange}% vs ${prevShort} · ${cmp.byKey.spending.verdict}`
                              : "Living expenses"
                          }
                          detail={`Daily avg ${fmtIDR(mEval.dailyAvg)} · Excluded ${fmtIDR(mEval.excluded)}`}
                          dimmed={Boolean(spotKpi && spotKpi !== "out")}
                          onSpotlight={(h) => setSpotKpi(h ? "out" : null)}
                        />
                      </StaggerItem>
                      <StaggerItem>
                        <KeynoteStat
                          label="Monthly Net"
                          value={<RollingIDR value={mEval.net} signed />}
                          sub={`vs ${prevShort} · ${cmp.byKey.net.verdict}`}
                          detail={`Saving rate ${cmp.byKey.savingRate.current}%`}
                          dimmed={Boolean(spotKpi && spotKpi !== "net")}
                          onSpotlight={(h) => setSpotKpi(h ? "net" : null)}
                          tone={mEval.net >= 0 ? "positive" : "negative"}
                        />
                      </StaggerItem>
                    </StaggerGroup>

                    <AnimatePresence mode="wait">
                      {spotKpi ? (
                        <motion.div
                          key={`cover-spot-${spotKpi}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0, transition: { duration: 0.34, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, y: -8, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                          className="pointer-events-none flex flex-1 flex-col justify-center space-y-[13px]"
                        >
                          <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                            {spotKpi === "in"
                              ? "Income Spotlight"
                              : spotKpi === "out"
                              ? "Spending Spotlight"
                              : "Monthly Net Spotlight"}
                          </p>
                          <p className="tabular text-[21px] leading-[34px] font-bold sm:text-[34px] sm:leading-[44px] lg:text-[55px] lg:leading-[64px]">
                            {spotKpi === "in"
                              ? `Prev ${prevShort} ${fmtIDR(cmp.byKey.income.previous)} · Delta ${cmp.byKey.income.delta >= 0 ? "+" : "-"}${fmtIDR(Math.abs(cmp.byKey.income.delta))}`
                              : spotKpi === "out"
                              ? `${fmtIDR(mEval.dailyAvg)}/day across ${breakdown.transactionCount || 0} expenses`
                              : `In ${fmtIDR(mEval.income)} − Out ${fmtIDR(mEval.spending)}`}
                          </p>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="cover-exec-notes"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                          className="grid gap-[21px] border-t border-border/60 pt-[21px] sm:grid-cols-2 lg:grid-cols-4"
                        >
                          {execNotes.map((n) => (
                            <div key={n.title} className="space-y-[5px]">
                              <p className="text-[13px] leading-[21px] font-semibold">
                                {n.title}
                              </p>
                              <p className="text-[13px] leading-[21px] text-muted-foreground">
                                {n.text}
                              </p>
                            </div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
                </AnimatePresence>
              </>
            )}

            {/* FULL-BLEED ZOOM INTO 6-MONTH CASHFLOW GROWTH */}
            {currentMeta.id === "zoom-cashflow" && (
              <>
                <div className="flex flex-wrap items-end justify-between gap-[13px]">
                  <div>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {hoveredCashflow
                        ? `${hoveredCashflow.fullName} · Cumulative ${fmtIDR(hoveredCashflow.cumulativeNet)}`
                        : "6-Month Trajectory"}
                    </p>
                    <h2 className="mt-[3px] text-[21px] leading-[34px] font-bold tracking-tight sm:text-[34px] sm:leading-[34px]">
                      {hoveredCashflow ? hoveredCashflow.fullName : "Cashflow Growth"}
                    </h2>
                  </div>
                  <SpotlightGroup className="flex flex-wrap gap-[34px]">
                    <KeynoteStat
                      label={hoveredCashflow ? "Income" : "6M Income"}
                      value={
                        <RollingIDR
                          value={hoveredCashflow ? hoveredCashflow.income : recent6Stats.inc}
                          fast={Boolean(hoveredCashflow)}
                        />
                      }
                      active={Boolean(hoveredCashflow)}
                      tone="positive"
                    />
                    <KeynoteStat
                      label={hoveredCashflow ? "Spending" : "6M Spending"}
                      value={
                        <RollingIDR
                          value={hoveredCashflow ? hoveredCashflow.spending : recent6Stats.spd}
                          fast={Boolean(hoveredCashflow)}
                        />
                      }
                      active={Boolean(hoveredCashflow)}
                    />
                    <KeynoteStat
                      label={hoveredCashflow ? "Net" : "6M Net"}
                      value={
                        <RollingIDR
                          value={hoveredCashflow ? hoveredCashflow.net : recent6Stats.net}
                          signed
                          fast={Boolean(hoveredCashflow)}
                        />
                      }
                      active={Boolean(hoveredCashflow)}
                      tone={
                        (hoveredCashflow ? hoveredCashflow.net : recent6Stats.net) >= 0
                          ? "positive"
                          : "negative"
                      }
                    />
                  </SpotlightGroup>
                </div>

                <div className="min-h-0 flex-1">
                  <CashflowGrowthLineChart
                    months={recent6}
                    height="fill"
                    hideFocusBar
                    onHoverChange={setHoveredCashflow}
                  />
                </div>

                <ChartHealthNote
                  rule={CHART_HEALTH_RULES.cashflowGrowth}
                  status={cmp.cashflowHealth.status}
                  badge={cmp.cashflowHealth.label}
                />
              </>
            )}

            {/* MONTHLY BREAKDOWN (OPEN CANVAS) */}
            {currentMeta.id === "monthly-overview" && (
              <>
                <div>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Monthly Breakdown
                  </p>
                  <h2 className="mt-[3px] text-[34px] leading-[34px] font-bold tracking-tight">
                    {formatMonthName(data.activeMonth)}
                  </h2>
                </div>

                <SpotlightGroup onActiveChange={setMonthlySpotKpi}>
                  <StaggerGroup className="grid gap-[34px] sm:grid-cols-2 lg:grid-cols-4">
                    <StaggerItem>
                      <KeynoteStat
                        spotlightId="spent"
                        label="Total Spent"
                        value={<RollingIDR value={mEval.spending} />}
                        sub={
                          cmp.byKey.spending.percentChange !== null
                            ? `${cmp.byKey.spending.delta >= 0 ? "+" : ""}${cmp.byKey.spending.percentChange}% vs ${prevShort} · ${cmp.byKey.spending.verdict}`
                            : `${breakdown.transactionCount || 0} expenses`
                        }
                      />
                    </StaggerItem>
                    <StaggerItem>
                      <KeynoteStat
                        spotlightId="in"
                        label="Money In"
                        value={<RollingIDR value={mEval.income} />}
                        sub={
                          cmp.byKey.income.percentChange !== null
                            ? `${cmp.byKey.income.delta >= 0 ? "+" : ""}${cmp.byKey.income.percentChange}% vs ${prevShort} · ${cmp.byKey.income.verdict}`
                            : "Total income"
                        }
                        tone="positive"
                      />
                    </StaggerItem>
                    <StaggerItem>
                      <KeynoteStat
                        spotlightId="daily"
                        label="Daily Average"
                        value={<RollingIDR value={mEval.dailyAvg} />}
                        sub="Per day"
                      />
                    </StaggerItem>
                    <StaggerItem>
                      <KeynoteStat
                        spotlightId="rate"
                        label="Saving Rate"
                        value={`${cmp.byKey.savingRate.current}%`}
                        sub={`Prev ${cmp.byKey.savingRate.previous}% · ${cmp.byKey.savingRate.verdict}`}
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

                <AnimatePresence mode="wait">
                  {monthlySpotKpi ? (
                    <motion.div
                      key={`mo-kpi-${monthlySpotKpi}`}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.34, ease: APPLE_EASE } }}
                      exit={{ opacity: 0, y: -8, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                      className="pointer-events-none flex flex-1 flex-col justify-center space-y-[13px] border-t border-border/60 pt-[21px]"
                    >
                      <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                        {monthlySpotKpi === "spent"
                          ? "Total Spent Spotlight"
                          : monthlySpotKpi === "in"
                          ? "Money In Spotlight"
                          : monthlySpotKpi === "daily"
                          ? "Daily Average Spotlight"
                          : "Saving Rate Spotlight"}
                      </p>
                      <p className="tabular text-[28px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[60px]">
                        {monthlySpotKpi === "spent"
                          ? `Prev ${prevShort} ${fmtIDR(cmp.byKey.spending.previous)} · ${breakdown.transactionCount || 0} expenses`
                          : monthlySpotKpi === "in"
                          ? `Net ${fmtIDR(mEval.net)} · Prev ${prevShort} ${fmtIDR(cmp.byKey.income.previous)}`
                          : monthlySpotKpi === "daily"
                          ? `${fmtIDR(mEval.dailyAvg)}/day · Excluded ${fmtIDR(mEval.excluded)}`
                          : `${cmp.byKey.savingRate.current}% vs 20%+ healthy benchmark`}
                      </p>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="mo-body"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1, transition: { duration: 0.34, ease: APPLE_EASE } }}
                      exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                      className="flex flex-1 flex-col justify-between gap-[21px]"
                    >
                      {(() => {
                        const mixBuckets = buildSpendingMix(breakdown.categories || [])
                        const activeMix = hoveredMixId
                          ? mixBuckets.find((b) => b.id === hoveredMixId)
                          : null
                        const mixTopTxs = activeMix
                          ? toTopTxList(monthTxs)
                              .filter((t) => getSpendingBucketId(t.category) === activeMix.id)
                              .sort((a, b) => b.amount - a.amount)
                              .slice(0, 3)
                          : []
                        const budgetInfo = extractBudgetStatus(data)
                        const allBudgetRows = budgetInfo.overall
                          ? [budgetInfo.overall, ...budgetInfo.items]
                          : budgetInfo.items
                        const activeBudget = hoveredBudgetCat
                          ? allBudgetRows.find((r) => r.category === hoveredBudgetCat)
                          : null
                        const budgetSafeDay =
                          activeBudget && !activeBudget.overBudget && budgetInfo.period.daysLeft > 0
                            ? Math.round(activeBudget.remaining / budgetInfo.period.daysLeft)
                            : 0
                        return (
                          <div className="grid gap-[34px] border-t border-border/60 pt-[21px] lg:grid-cols-2">
                            <AnimatePresence mode="wait">
                              {activeBudget ? (
                                <motion.div
                                  key={`mo-budget-spot-${activeBudget.category}`}
                                  initial={{ opacity: 0, x: -12 }}
                                  animate={{ opacity: 1, x: 0, transition: { duration: 0.32, ease: APPLE_EASE } }}
                                  exit={{ opacity: 0, x: 8, transition: { duration: 0.2, ease: APPLE_EXIT_EASE } }}
                                  className="pointer-events-none flex flex-col justify-center space-y-[8px]"
                                >
                                  <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                                    {activeBudget.label} · {activeBudget.percentUsed}% used
                                  </p>
                                  <p
                                    className={cn(
                                      "tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]",
                                      activeBudget.overBudget
                                        ? "text-red-600 dark:text-red-400"
                                        : "text-emerald-600 dark:text-emerald-400"
                                    )}
                                  >
                                    {activeBudget.overBudget ? "Over " : "Left "}
                                    <RollingIDR value={Math.abs(activeBudget.remaining)} fast />
                                  </p>
                                  <p className="tabular text-[21px] leading-[29px] font-medium text-muted-foreground">
                                    Spent {fmtIDR(activeBudget.spent)} / {fmtIDR(activeBudget.limit)}
                                    {budgetSafeDay > 0 ? ` · Safe ${fmtIDR(budgetSafeDay)}/day` : ""}
                                  </p>
                                </motion.div>
                              ) : (
                                <motion.div
                                  key="mo-mix-col"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1, transition: { duration: 0.3, ease: APPLE_EASE } }}
                                  exit={{ opacity: 0, transition: { duration: 0.18, ease: APPLE_EXIT_EASE } }}
                                >
                                  <OpenSpendingMix
                                    categories={breakdown.categories || []}
                                    title="Essentials vs Food vs Lifestyle"
                                    hoveredId={hoveredMixId}
                                    onHoverId={setHoveredMixId}
                                  />
                                </motion.div>
                              )}
                            </AnimatePresence>

                            <AnimatePresence mode="wait">
                              {activeMix ? (
                                <motion.div
                                  key={`mo-mix-spot-${activeMix.id}`}
                                  initial={{ opacity: 0, x: 12 }}
                                  animate={{ opacity: 1, x: 0, transition: { duration: 0.32, ease: APPLE_EASE } }}
                                  exit={{ opacity: 0, x: -8, transition: { duration: 0.2, ease: APPLE_EXIT_EASE } }}
                                  className="pointer-events-none flex flex-col justify-center space-y-[8px]"
                                >
                                  <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                                    {activeMix.label} Spotlight
                                  </p>
                                  <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]">
                                    <RollingIDR value={activeMix.amount} fast />
                                  </p>
                                  <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground">
                                    {activeMix.sharePercent}% of monthly spending
                                  </p>
                                  <DonutTopTransactionsList transactions={mixTopTxs} showCategory />
                                </motion.div>
                              ) : (
                                <motion.div
                                  key="mo-budget-col"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1, transition: { duration: 0.3, ease: APPLE_EASE } }}
                                  exit={{ opacity: 0, transition: { duration: 0.18, ease: APPLE_EXIT_EASE } }}
                                >
                                  <OpenBudgetPace
                                    data={data}
                                    hoveredCat={hoveredBudgetCat}
                                    onHoverCat={setHoveredBudgetCat}
                                  />
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        )
                      })()}

                      <div className="grid gap-[21px] border-t border-border/60 pt-[21px] sm:grid-cols-2 lg:grid-cols-4">
                        {mEval.notes.map((n) => (
                          <div key={n.title} className="space-y-[5px]">
                            <p className="text-[13px] leading-[21px] font-semibold">
                              {n.title}
                            </p>
                            <p className="text-[13px] leading-[21px] text-muted-foreground">
                              {n.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}

            {/* FULL-HEIGHT ZOOM INTO DAILY PACE & EXPENSE SCATTER */}
            {currentMeta.id === "zoom-daily-scatter" && (
              <>
                {(() => {
                  const activeOutlier = hoveredOutlierId
                    ? top3Outliers.find((t) => `outlier-${t.id}` === hoveredOutlierId)
                    : null
                  const spotRight = hoveredDaily || hoveredScatter || activeOutlier
                  return (
                    <>
                      <div className="flex flex-wrap items-end justify-between gap-[13px]">
                        <div>
                          <p className="text-[13px] leading-[21px] text-muted-foreground">
                            {formatMonthName(data.activeMonth)} · Daily Pacing &amp; Outliers
                          </p>
                          <h2 className="mt-[3px] text-[34px] leading-[34px] font-bold tracking-tight">
                            Daily Pace &amp; Large Purchases
                          </h2>
                        </div>
                        {spotRight && (
                          <div className="text-right">
                            <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                              {hoveredDaily
                                ? `Day ${hoveredDaily.day} · ${hoveredDaily.date} · Cumul ${fmtIDR(hoveredDaily.cumulativeSpend)}`
                                : hoveredScatter
                                ? `${hoveredScatter.description} · ${hoveredScatter.date}`
                                : `${activeOutlier?.description || "-"} · ${activeOutlier?.date || ""}`}
                            </p>
                            <p className="tabular text-[21px] leading-[29px] font-bold tracking-tight sm:text-[34px] sm:leading-[34px]">
                              <RollingIDR
                                value={
                                  hoveredDaily
                                    ? hoveredDaily.dailySpend
                                    : hoveredScatter
                                    ? hoveredScatter.amount
                                    : activeOutlier?.amount || 0
                                }
                                fast
                              />
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="grid min-h-0 flex-1 gap-[34px] lg:grid-cols-2">
                        <div className="flex min-h-0 flex-col gap-[8px]">
                          <div className="flex flex-wrap items-baseline justify-between gap-[8px]">
                            <p className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                              {hoveredDaily
                                ? `Day ${hoveredDaily.day} (${hoveredDaily.date})`
                                : "Daily Spend & Cumulative Curve"}
                            </p>
                            {hoveredDaily && (
                              <p className="tabular text-[21px] leading-[26px] font-bold text-foreground">
                                <RollingIDR value={hoveredDaily.dailySpend} fast />
                              </p>
                            )}
                          </div>
                          <div className="min-h-0 flex-1">
                            <DailyCumulativeComboChart
                              transactions={monthTxs}
                              height="fill"
                              hideFocusBar
                              onHoverChange={setHoveredDaily}
                            />
                          </div>
                          <p className="text-[13px] leading-[21px] text-muted-foreground">
                            {CHART_HEALTH_RULES.dailyPace}
                          </p>
                        </div>

                        <div className="flex min-h-0 flex-col gap-[8px]">
                          <div className="flex flex-wrap items-baseline justify-between gap-[8px]">
                            <p className="truncate text-[13px] leading-[21px] font-semibold text-muted-foreground">
                              {hoveredScatter
                                ? `${hoveredScatter.description} · ${hoveredScatter.date}`
                                : "Expense Scatter (Day vs Amount)"}
                            </p>
                            {hoveredScatter && (
                              <p className="tabular text-[21px] leading-[26px] font-bold text-red-600 dark:text-red-400">
                                -<RollingIDR value={hoveredScatter.amount} fast />
                              </p>
                            )}
                          </div>
                          <div className="min-h-0 flex-1">
                            <MonthlyExpenseScatterChart
                              transactions={monthTxs}
                              height="fill"
                              hideFocusBar
                              onHoverChange={setHoveredScatter}
                            />
                          </div>
                          <p className="text-[13px] leading-[21px] text-muted-foreground">
                            {CHART_HEALTH_RULES.expenseScatter}
                          </p>
                        </div>
                      </div>

                      {top3Outliers.length > 0 && (
                        <SpotlightGroup onActiveChange={setHoveredOutlierId}>
                          <StaggerGroup className="grid gap-[21px] border-t border-border/60 pt-[21px] sm:grid-cols-3">
                            {top3Outliers.map((tx, idx) => (
                              <StaggerItem key={tx.id}>
                                <KeynoteStat
                                  spotlightId={`outlier-${tx.id}`}
                                  label={`#${idx + 1} Largest · ${tx.date}`}
                                  value={<RollingIDR value={tx.amount} />}
                                  sub={`${tx.description || "-"} · ${tx.categoryLabel || tx.category}`}
                                />
                              </StaggerItem>
                            ))}
                          </StaggerGroup>
                        </SpotlightGroup>
                      )}
                    </>
                  )
                })()}
              </>
            )}

            {/* FULL-HEIGHT ZOOM INTO CATEGORIES & MOVERS */}
            {currentMeta.id === "zoom-categories" && (
              <>
                <div>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    {formatMonthName(data.activeMonth)} · Category Breakdown
                  </p>
                  <h2 className="mt-[3px] text-[34px] leading-[34px] font-bold tracking-tight">
                    Where Did the Money Go?
                  </h2>
                </div>

                {(() => {
                  const activeMover = hoveredMover
                    ? [...movers.increases, ...movers.savings].find(
                        (m) =>
                          `inc-${m.category}` === hoveredMover ||
                          `sav-${m.category}` === hoveredMover
                      )
                    : null
                  const spotTopTxs = hoveredCatBar
                    ? toTopTxList(monthTxs)
                        .filter((t) => t.category === hoveredCatBar.category)
                        .sort((a, b) => b.amount - a.amount)
                        .slice(0, 3)
                    : activeMover
                    ? toTopTxList(monthTxs)
                        .filter((t) => t.category === activeMover.category)
                        .sort((a, b) => b.amount - a.amount)
                        .slice(0, 3)
                    : []
                  return (
                    <div className="grid min-h-0 flex-1 gap-[34px] lg:grid-cols-12">
                      <div className="min-h-0 lg:col-span-7">
                        <AnimatePresence mode="wait">
                          {activeMover ? (
                            <motion.div
                              key={`zcat-mover-spot-${activeMover.category}`}
                              initial={{ opacity: 0, x: -16 }}
                              animate={{ opacity: 1, x: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
                              exit={{ opacity: 0, x: 10, transition: { duration: 0.24, ease: APPLE_EXIT_EASE } }}
                              className="pointer-events-none flex h-full flex-col justify-center space-y-[13px]"
                            >
                              <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                                {activeMover.label} · vs Last Month
                              </p>
                              <p
                                className={cn(
                                  "tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[72px] lg:leading-[72px]",
                                  activeMover.delta > 0
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-emerald-600 dark:text-emerald-400"
                                )}
                              >
                                {activeMover.delta > 0 ? "+" : "-"}
                                <RollingIDR value={Math.abs(activeMover.delta)} fast />
                              </p>
                              <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground">
                                {fmtIDR(activeMover.previous)} → {fmtIDR(activeMover.current)}
                              </p>
                              <DonutTopTransactionsList transactions={spotTopTxs} large />
                            </motion.div>
                          ) : (
                            <motion.div
                              key="zcat-bars"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                              exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                              className="h-full"
                            >
                              <CategoryBarChart
                                items={catChartData}
                                fill
                                hideFocusBar
                                onHoverItem={setHoveredCatBar}
                              />
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      <div className="flex flex-col justify-center lg:col-span-5" onMouseLeave={leaveMover}>
                        <AnimatePresence mode="wait">
                          {hoveredCatBar ? (
                            <motion.div
                              key={`zcat-bar-spot-${hoveredCatBar.category}`}
                              initial={{ opacity: 0, x: 16 }}
                              animate={{ opacity: 1, x: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
                              exit={{ opacity: 0, x: -10, transition: { duration: 0.24, ease: APPLE_EXIT_EASE } }}
                              className="pointer-events-none space-y-[13px]"
                            >
                              <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                                {hoveredCatBar.label}
                              </p>
                              <p className="tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[72px] lg:leading-[72px]">
                                <RollingIDR value={hoveredCatBar.amount} fast />
                              </p>
                              <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground">
                                {hoveredCatBar.sharePercent}%{" "}
                                <span className="text-[13px] font-normal sm:text-[21px]">
                                  of {formatMonthName(data.activeMonth)} spending
                                </span>
                              </p>
                              <DonutTopTransactionsList transactions={spotTopTxs} large />
                            </motion.div>
                          ) : (
                            <motion.div
                              key="zcat-movers"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                              exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                              className="space-y-[34px]"
                            >
                              <div className="space-y-[8px]">
                                <p className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                                  Top Increases vs{" "}
                                  {movers.previousMonth
                                    ? formatMonthName(movers.previousMonth)
                                    : "Last Month"}
                                </p>
                                <div className="divide-y divide-border/60">
                                  {movers.increases.map((m) => {
                                    const key = `inc-${m.category}`
                                    const isFocused = hoveredMover === key
                                    const isDimmed = hoveredMover !== null && hoveredMover !== key
                                    return (
                                      <div
                                        key={m.category}
                                        onMouseEnter={() => enterMover(key)}
                                        className={cn(
                                          "flex origin-left items-baseline justify-between py-[13px] text-[13px] leading-[21px] transition-all duration-500 ease-out",
                                          isDimmed && "opacity-20",
                                          isFocused && "scale-[1.03] font-semibold"
                                        )}
                                      >
                                        <span className="font-medium">{m.label}</span>
                                        <span className="tabular font-semibold text-red-600 dark:text-red-400">
                                          +{fmtIDR(m.delta)}
                                        </span>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>

                              <div className="space-y-[8px]">
                                <p className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                                  Top Savings
                                </p>
                                <div className="divide-y divide-border/60">
                                  {movers.savings.map((m) => {
                                    const key = `sav-${m.category}`
                                    const isFocused = hoveredMover === key
                                    const isDimmed = hoveredMover !== null && hoveredMover !== key
                                    return (
                                      <div
                                        key={m.category}
                                        onMouseEnter={() => enterMover(key)}
                                        className={cn(
                                          "flex origin-left items-baseline justify-between py-[13px] text-[13px] leading-[21px] transition-all duration-500 ease-out",
                                          isDimmed && "opacity-20",
                                          isFocused && "scale-[1.03] font-semibold"
                                        )}
                                      >
                                        <span className="font-medium">{m.label}</span>
                                        <span className="tabular font-semibold text-emerald-600 dark:text-emerald-400">
                                          -{fmtIDR(Math.abs(m.delta))}
                                        </span>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  )
                })()}
              </>
            )}

            {/* ANNUAL EXECUTIVE SUMMARY */}
            {currentMeta.id === "annual-overview" && (
              <>
                <div
                  className={cn(
                    "origin-left space-y-[13px] transition-all duration-500 ease-out",
                    spotKpi && "pointer-events-none opacity-0",
                    heroHover === "annualNet" && "scale-[1.04]"
                  )}
                  onMouseEnter={() => enterHero("annualNet")}
                  onMouseLeave={leaveHero}
                  onClick={() => (heroHover === "annualNet" ? clearHero() : enterHero("annualNet"))}
                >
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Annual Evaluation · {data.activeYear} Full Year
                  </p>
                  <p
                    className={cn(
                      "tabular text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]",
                      annual.net >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    )}
                  >
                    <RollingIDR value={annual.net} signed />
                  </p>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Full-Year Net Cashflow · {annual.totalTx} transactions
                  </p>
                </div>

                <AnimatePresence mode="wait">
                {heroHover === "annualNet" ? (
                  <motion.div
                    key="annual-hero-spot"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0, transition: { duration: 0.36, ease: APPLE_EASE } }}
                    exit={{ opacity: 0, y: -8, transition: { duration: 0.24, ease: APPLE_EXIT_EASE } }}
                    className="pointer-events-none flex flex-1 flex-col justify-center space-y-[13px]"
                  >
                    <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                      {data.activeYear} Full-Year Spotlight
                    </p>
                    <p className="tabular text-[21px] leading-[34px] font-bold sm:text-[34px] sm:leading-[44px] lg:text-[55px] lg:leading-[64px]">
                      In {fmtIDR(annual.income)} − Out {fmtIDR(annual.spending)}
                    </p>
                    <p className="text-[21px] leading-[29px] text-muted-foreground">
                      {annualSavingRate ?? 0}% saved · {wrapped.surplusMonths} of {wrapped.activeMonthsCount} months in surplus
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="annual-kpis"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                    exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                    className="flex flex-1 flex-col justify-between gap-[21px]"
                  >
                    <StaggerGroup
                      className={cn(
                        "grid gap-[34px] border-t pt-[34px] transition-colors duration-500 ease-out sm:grid-cols-3",
                        spotKpi ? "border-transparent" : "border-border/60"
                      )}
                    >
                      <StaggerItem>
                        <KeynoteStat
                          label={`Income (${data.activeYear})`}
                          value={<RollingIDR value={annual.income} />}
                          sub="Total income"
                          detail={`${wrapped.surplusMonths} of ${wrapped.activeMonthsCount} months in surplus`}
                          dimmed={Boolean(spotKpi && spotKpi !== "a-in")}
                          onSpotlight={(h) => setSpotKpi(h ? "a-in" : null)}
                          tone="positive"
                        />
                      </StaggerItem>
                      <StaggerItem>
                        <KeynoteStat
                          label={`Spending (${data.activeYear})`}
                          value={<RollingIDR value={annual.spending} />}
                          sub={`Avg ${fmtIDR(annual.avgMonthly)} / month`}
                          detail={
                            wrapped.peakMonth
                              ? `Peak ${formatMonthName(wrapped.peakMonth.month)}: ${fmtIDR(wrapped.peakMonth.total)}`
                              : undefined
                          }
                          dimmed={Boolean(spotKpi && spotKpi !== "a-out")}
                          onSpotlight={(h) => setSpotKpi(h ? "a-out" : null)}
                        />
                      </StaggerItem>
                      <StaggerItem>
                        <KeynoteStat
                          label="Excluded"
                          value={<RollingIDR value={annual.excluded} />}
                          sub="Capital & loans"
                          detail="Kept separate from living expenses"
                          dimmed={Boolean(spotKpi && spotKpi !== "a-excl")}
                          onSpotlight={(h) => setSpotKpi(h ? "a-excl" : null)}
                        />
                      </StaggerItem>
                    </StaggerGroup>

                    <AnimatePresence mode="wait">
                      {spotKpi ? (
                        <motion.div
                          key={`annual-spot-${spotKpi}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0, transition: { duration: 0.34, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, y: -8, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                          className="pointer-events-none flex flex-1 flex-col justify-center space-y-[13px]"
                        >
                          <p className="text-[13px] leading-[21px] tracking-widest text-muted-foreground uppercase">
                            {spotKpi === "a-in"
                              ? `${data.activeYear} Income Spotlight`
                              : spotKpi === "a-out"
                              ? `${data.activeYear} Spending Spotlight`
                              : "Excluded Funds Spotlight"}
                          </p>
                          <p className="tabular text-[21px] leading-[34px] font-bold sm:text-[34px] sm:leading-[44px] lg:text-[55px] lg:leading-[64px]">
                            {spotKpi === "a-in"
                              ? `${wrapped.surplusMonths} of ${wrapped.activeMonthsCount} months ended in surplus`
                              : spotKpi === "a-out"
                              ? `Avg ${fmtIDR(annual.avgMonthly)}/mo · Peak ${wrapped.peakMonth ? formatMonthName(wrapped.peakMonth.month) : "-"}`
                              : `${fmtIDR(annual.excluded)} in capital transfers & loans kept separate`}
                          </p>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="annual-exec-notes"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1, transition: { duration: 0.36, ease: APPLE_EASE } }}
                          exit={{ opacity: 0, transition: { duration: 0.22, ease: APPLE_EXIT_EASE } }}
                          className="grid gap-[34px] border-t border-border/60 pt-[21px] lg:grid-cols-2"
                        >
                          <OpenSpendingMix
                            categories={annual.topCategories}
                            title={`Annual Spending Split (${data.activeYear})`}
                          />
                          <div className="grid gap-[13px] sm:grid-cols-2">
                            {annual.notes.map((n) => (
                              <div key={n.title} className="space-y-[5px]">
                                <p className="text-[13px] leading-[21px] font-semibold">
                                  {n.title}
                                </p>
                                <p className="text-[13px] leading-[21px] text-muted-foreground">
                                  {n.text}
                                </p>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
                </AnimatePresence>
              </>
            )}

            {/* FULL-HEIGHT ZOOM INTO FULL-YEAR CHARTS */}
            {currentMeta.id === "zoom-annual" && (
              <>
                <div className="flex flex-wrap items-end justify-between gap-[13px]">
                  <div>
                    <p className="text-[13px] leading-[21px] text-muted-foreground">
                      {hoveredAnnual
                        ? `${hoveredAnnual.fullName} · ${hoveredAnnual.txCount} expenses`
                        : `${data.activeYear} Trajectory`}
                    </p>
                    <h2 className="mt-[3px] text-[21px] leading-[34px] font-bold tracking-tight sm:text-[34px] sm:leading-[34px]">
                      {hoveredAnnual ? hoveredAnnual.fullName : "Full-Year Growth & Activity"}
                    </h2>
                  </div>

                  <SpotlightGroup className="flex flex-wrap gap-[34px]">
                    <KeynoteStat
                      label={hoveredAnnual ? "Income" : `${data.activeYear} Income`}
                      value={
                        <RollingIDR
                          value={hoveredAnnual ? hoveredAnnual.income : annual.income}
                          fast={Boolean(hoveredAnnual)}
                        />
                      }
                      active={Boolean(hoveredAnnual)}
                      tone="positive"
                    />
                    <KeynoteStat
                      label={hoveredAnnual ? "Spent" : `${data.activeYear} Spent`}
                      value={
                        <RollingIDR
                          value={hoveredAnnual ? hoveredAnnual.spending : annual.spending}
                          fast={Boolean(hoveredAnnual)}
                        />
                      }
                      active={Boolean(hoveredAnnual)}
                    />
                    <KeynoteStat
                      label={hoveredAnnual ? "Net" : `${data.activeYear} Net`}
                      value={
                        <RollingIDR
                          value={hoveredAnnual ? hoveredAnnual.net : annual.net}
                          signed
                          fast={Boolean(hoveredAnnual)}
                        />
                      }
                      active={Boolean(hoveredAnnual)}
                      tone={(hoveredAnnual ? hoveredAnnual.net : annual.net) >= 0 ? "positive" : "negative"}
                    />
                  </SpotlightGroup>

                  <ButtonGroup>
                    <Button
                      variant={annualChartTab === "growth" ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setHoveredAnnual(null)
                        setAnnualChartTab("growth")
                      }}
                    >
                      Growth Curve
                    </Button>
                    <Button
                      variant={annualChartTab === "combo" ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setHoveredAnnual(null)
                        setAnnualChartTab("combo")
                      }}
                    >
                      Spend vs Activity
                    </Button>
                    <Button
                      variant={annualChartTab === "scatter" ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        setHoveredAnnual(null)
                        setAnnualChartTab("scatter")
                      }}
                    >
                      Monthly Scatter
                    </Button>
                  </ButtonGroup>
                </div>

                <div className="min-h-0 flex-1">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={annualChartTab}
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.56, ease: APPLE_EASE }}
                      className="h-full w-full"
                    >
                      {annualChartTab === "growth" && (
                        <CashflowGrowthLineChart
                          months={annual.months}
                          height="fill"
                          hideFocusBar
                          onHoverChange={setHoveredAnnual}
                        />
                      )}
                      {annualChartTab === "combo" && (
                        <SpendVsCountComboChart
                          months={annual.months}
                          activeMonth={data.activeMonth}
                          height="fill"
                          hideFocusBar
                          onHoverChange={setHoveredAnnual}
                        />
                      )}
                      {annualChartTab === "scatter" && (
                        <AnnualMonthScatterChart
                          months={annual.months}
                          height="fill"
                          hideFocusBar
                          onHoverChange={setHoveredAnnual}
                        />
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                <ChartHealthNote
                  rule={
                    annualChartTab === "growth"
                      ? CHART_HEALTH_RULES.cashflowGrowth
                      : annualChartTab === "combo"
                      ? CHART_HEALTH_RULES.spendVsActivity
                      : CHART_HEALTH_RULES.annualScatter
                  }
                  status={
                    annualChartTab === "growth"
                      ? annual.net >= 0
                        ? "healthy"
                        : "alert"
                      : undefined
                  }
                  badge={
                    annualChartTab === "growth"
                      ? annual.net >= 0
                        ? "Healthy · Full-Year Surplus"
                        : "Needs Attention · Annual Deficit"
                      : undefined
                  }
                />
              </>
            )}

            {/* OPEN BALANCE SHEET & ANNUAL TOP CATEGORIES */}
            {currentMeta.id === "balance-sheet" && (
              <>
                <div>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Balance Sheet &amp; Annual Priorities
                  </p>
                  <h2 className="mt-[3px] text-[34px] leading-[34px] font-bold tracking-tight">
                    Balance Sheet (Neraca) &amp; Top Needs
                  </h2>
                </div>

                <div className="grid min-h-0 flex-1 gap-[34px] lg:grid-cols-2">
                  <div className="flex min-h-0 min-w-0 flex-col justify-between gap-[13px]">
                    <div className="min-h-0 flex-1">
                      <BalanceSheetChart
                        wallets={wallets}
                        assets={balanceHealth.assets}
                        liabilities={balanceHealth.liabilities}
                        netWorth={balanceHealth.netWorth}
                        height="fill"
                      />
                    </div>
                    <ChartHealthNote
                      rule={balanceHealth.rule}
                      status={balanceHealth.status}
                      badge={balanceHealth.badge}
                    />
                  </div>

                  <div className="flex min-h-0 min-w-0 flex-col gap-[13px]">
                    <p className="text-[13px] leading-[21px] font-semibold text-muted-foreground">
                      Top 5 Spending Categories ({data.activeYear})
                    </p>
                    <div className="min-h-0 flex-1">
                      <CategoryBarChart items={topAnnualCats} fill />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* GOAL 01: BMW F90 2014 3D SHOWROOM */}
            {currentMeta.id === "goal-bmw" && (
              <GoalsShowcase data={data} goalId="bmw" keynote />
            )}

            {/* GOAL 02: IPHONE 18 PRO 3D SHOWROOM */}
            {currentMeta.id === "goal-iphone" && (
              <GoalsShowcase data={data} goalId="iphone" keynote />
            )}

            {/* NEXT MONTH ACTION PLAN */}
            {currentMeta.id === "action-plan" && (
              <div className="my-auto mx-auto w-full max-w-3xl space-y-[21px]">
                <div>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Closing Discussion · {formatMonthName(data.activeMonth)}
                  </p>
                  <h2 className="mt-[3px] text-[34px] leading-[34px] font-bold tracking-tight">
                    Our Plan for Next Month
                  </h2>
                </div>

                <NextMonthPlanCard month={data.activeMonth} />
              </div>
            )}

            {/* CLOSING PRAYER & THANK YOU */}
            {currentMeta.id === "closing" && (
              <StaggerGroup className="my-auto mx-auto flex max-w-3xl flex-col items-center justify-center space-y-[34px] text-center">
                <StaggerItem>
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-[21px] leading-[34px] text-foreground/90 lg:text-[34px] lg:leading-[55px]"
                  >
                    الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ
                  </p>
                </StaggerItem>

                <StaggerItem className="space-y-[13px]">
                  <p
                    dir="rtl"
                    lang="ar"
                    className="text-[21px] leading-[34px] text-muted-foreground"
                  >
                    اللَّهُمَّ بَارِكْ لَنَا فِيمَا رَزَقْتَنَا وَارْزُقْنَا خَيْرًا مِنْهُ
                  </p>
                  <p className="mx-auto max-w-2xl text-[13px] leading-[21px] text-muted-foreground">
                    &ldquo;O Allah, bless us in what You have provided for us, and grant us gratitude and even better provision ahead.&rdquo;
                  </p>
                </StaggerItem>

                <StaggerItem className="w-[55px] border-t border-border/80">
                  <span className="sr-only">Divider</span>
                </StaggerItem>

                <StaggerItem className="space-y-[8px]">
                  <h2 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px] lg:text-[89px] lg:leading-[89px]">
                    Thank You.
                  </h2>
                  <p className="text-[13px] leading-[21px] text-muted-foreground">
                    Anderasinggih Financial Report · {formatMonthName(data.activeMonth)}
                  </p>
                </StaggerItem>
              </StaggerGroup>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Minimal Floating Keynote HUD */}
      <div className="fixed inset-x-0 bottom-[13px] z-40 flex items-center justify-center px-[13px] opacity-85 transition-opacity hover:opacity-100 sm:bottom-[21px] sm:justify-between sm:px-[34px] sm:opacity-35 lg:px-[55px]">
        <div className="hidden items-center gap-[5px] sm:flex">
          {DECK_SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`Slide ${idx + 1}: ${s.title}`}
              title={`${idx + 1}. ${s.title}`}
              className={cn(
                "h-[5px] cursor-pointer rounded-full transition-all",
                idx === index
                  ? "w-[21px] bg-foreground"
                  : "w-[5px] bg-muted-foreground/40 hover:bg-muted-foreground"
              )}
            />
          ))}
        </div>

        <ButtonGroup className="bg-background/95 shadow-sm backdrop-blur-xs">
          <Button variant="outline" size="sm" disabled={index === 0} onClick={goPrev}>
            Prev
          </Button>
          <ButtonGroupText className="tabular bg-background px-[13px] text-[13px] leading-[21px] text-muted-foreground">
            <span className="hidden sm:inline">{currentMeta.title} · </span>
            {index + 1} / {DECK_SLIDES.length}
          </ButtonGroupText>
          <Button
            variant="outline"
            size="sm"
            disabled={index === DECK_SLIDES.length - 1}
            onClick={goNext}
          >
            Next
          </Button>
          <Button variant="outline" size="sm" onClick={onToggleTheme}>
            {isDark ? "Light" : "Dark"}
          </Button>
          <Button variant="outline" size="sm" onClick={onExit}>
            Exit
          </Button>
        </ButtonGroup>
      </div>
    </div>
  )
}
