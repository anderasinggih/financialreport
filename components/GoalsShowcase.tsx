"use client"

import { useMemo, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { BmwShowroom3D } from "@/components/BmwShowroom3D"
import { APPLE_EASE, APPLE_EXIT_EASE } from "@/components/MotionPrimitives"
import { RollingIDR } from "@/components/RollingCurrency"
import { SpotlightGroup, useSpotlightItem } from "@/components/Spotlight"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { buildAnnualEvaluation, evaluateBalanceSheetHealth } from "@/lib/analysis"
import type { DashboardResponse } from "@/lib/api"
import { fmtCompact, fmtIDR } from "@/lib/format"
import { cn } from "cn"

const DREAM_CAR_TARGET = 250_000_000
const DREAM_CAR_NAME = "BMW F90 2014"
const SAVING_PLANS = [5_000_000, 10_000_000, 15_000_000, 20_000_000]

function GoalMetricTile({
  id,
  label,
  value,
  sub,
  tone,
}: {
  id: string
  label: string
  value: React.ReactNode
  sub: string
  tone?: "positive" | "negative"
}) {
  const item = useSpotlightItem(id)
  const isActive = Boolean(item?.isActive)
  const isDimmed = Boolean(item?.isDimmed)

  return (
    <div
      onMouseEnter={() => item?.onEnter({ id, label, value, detail: sub, tone })}
      onMouseLeave={() => item?.onLeave()}
      onClick={() => item?.onToggle({ id, label, value, detail: sub, tone })}
      className={cn(
        "origin-left cursor-default space-y-[5px] transition-all duration-500 ease-out",
        isDimmed && "scale-[0.98] opacity-20",
        isActive && "z-10 scale-[1.06]"
      )}
    >
      <p className="text-[12px] leading-[18px] tracking-wider text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "tabular text-[21px] leading-[28px] font-bold tracking-tight sm:text-[28px] sm:leading-[34px]",
          tone === "positive" && "text-emerald-600 dark:text-emerald-400",
          tone === "negative" && "text-red-600 dark:text-red-400"
        )}
      >
        {value}
      </p>
      <p className="text-[13px] leading-[21px] text-muted-foreground">{sub}</p>
    </div>
  )
}

export function GoalsShowcase({
  data,
  isDark = false,
  keynote = false,
}: {
  data: DashboardResponse
  isDark?: boolean
  keynote?: boolean
}) {
  const [monthlyPlan, setMonthlyPlan] = useState<number>(15_000_000)
  const [hoveredPlanId, setHoveredPlanId] = useState<string | null>(null)

  const metrics = useMemo(() => {
    const annual = buildAnnualEvaluation(data)
    const balance = evaluateBalanceSheetHealth(data)
    const liquidCash = Math.max(
      0,
      Number(data.wallets?.summary?.totalLiquidCash ?? balance.assets ?? 0)
    )
    const netWorth = Math.max(0, Number(data.summary?.netWorth ?? balance.netWorth ?? 0))
    const currentBase = Math.max(liquidCash, netWorth)
    const progressPct = Math.min(
      100,
      Number(((currentBase / DREAM_CAR_TARGET) * 100).toFixed(1))
    )
    const remaining = Math.max(0, DREAM_CAR_TARGET - currentBase)
    const activeMonths = annual.months.filter(
      (m) => Number(m.total || 0) > 0 || Number(m.incomeTotal || 0) > 0
    ).length
    const avgMonthlyNet =
      activeMonths > 0 ? Math.round(annual.net / activeMonths) : 0
    const etaMonthsAtPlan =
      remaining > 0 && monthlyPlan > 0 ? Math.ceil(remaining / monthlyPlan) : 0
    const targetYear = new Date().getFullYear() + Math.floor(etaMonthsAtPlan / 12)

    return {
      currentBase,
      liquidCash,
      progressPct,
      remaining,
      avgMonthlyNet,
      etaMonthsAtPlan,
      targetYear,
    }
  }, [data, monthlyPlan])

  const etaHeadline =
    metrics.remaining === 0
      ? "Goal Funded"
      : `${metrics.etaMonthsAtPlan} Months`

  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 items-center gap-[21px] lg:grid-cols-12 lg:gap-[34px]",
        !keynote && "py-[8px]"
      )}
    >
      {/* Left / Main Stage: Interactive 3D Showroom */}
      <div
        className={cn(
          "relative min-w-0",
          keynote
            ? "h-[340px] sm:h-[420px] lg:col-span-7 lg:h-full"
            : "h-[320px] sm:h-[420px] lg:col-span-7 lg:h-[520px]"
        )}
      >
        <BmwShowroom3D isDark={isDark} />
      </div>

      {/* Right Stage: Vision, Manifestation & Live Worthful Progress */}
      <div className="flex min-w-0 flex-col justify-center space-y-[21px] lg:col-span-5">
        <div className="space-y-[8px]">
          <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
            Vision &amp; Manifestation Goal
          </p>
          <h2 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]">
            {DREAM_CAR_NAME}
          </h2>
          <p className="tabular text-[21px] leading-[29px] font-semibold text-muted-foreground">
            Target Cash Goal ·{" "}
            <span className="text-foreground">
              {fmtIDR(DREAM_CAR_TARGET)} ({fmtCompact(DREAM_CAR_TARGET)})
            </span>
          </p>
        </div>

        {/* Live Progress Meter */}
        <div className="space-y-[8px] border-t border-border/60 pt-[13px]">
          <div className="flex items-baseline justify-between text-[13px] leading-[21px]">
            <span className="font-semibold text-foreground">
              Live Progress ({metrics.progressPct}%)
            </span>
            <span className="tabular text-muted-foreground">
              {fmtCompact(metrics.currentBase)} / {fmtCompact(DREAM_CAR_TARGET)}
            </span>
          </div>
          <div className="h-[10px] w-full overflow-hidden rounded-full bg-muted">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, metrics.progressPct)}%` }}
              transition={{ duration: 1.35, delay: 0.2, ease: APPLE_EASE }}
              className="h-full rounded-full bg-emerald-500"
            />
          </div>
          <p className="text-[13px] leading-[21px] text-muted-foreground">
            {metrics.remaining === 0
              ? "Fully funded by live balances — ready whenever the right unit arrives."
              : `Still ${fmtIDR(metrics.remaining)} away · Current annual net pace ${
                  metrics.avgMonthlyNet > 0
                    ? `+${fmtCompact(metrics.avgMonthlyNet)}/mo`
                    : fmtIDR(metrics.avgMonthlyNet)
                }`}
          </p>
        </div>

        {/* 500ms Debounced Spotlight KPI Grid */}
        <SpotlightGroup onActiveChange={setHoveredPlanId}>
          <div className="grid grid-cols-2 gap-[21px] border-t border-border/60 pt-[13px]">
            <GoalMetricTile
              id="current-fund"
              label="Current Position"
              value={<RollingIDR value={metrics.currentBase} fast />}
              sub="Cash & net worth base"
              tone="positive"
            />
            <GoalMetricTile
              id="remaining-goal"
              label="Remaining Target"
              value={<RollingIDR value={metrics.remaining} fast />}
              sub={`Towards ${fmtCompact(DREAM_CAR_TARGET)}`}
            />
            <GoalMetricTile
              id="target-eta"
              label="Projected Arrival"
              value={etaHeadline}
              sub={`At ${fmtCompact(monthlyPlan)}/mo savings`}
              tone="positive"
            />
            <GoalMetricTile
              id="avg-pace"
              label="Actual Saving Pace"
              value={
                <RollingIDR value={Math.max(0, metrics.avgMonthlyNet)} fast />
              }
              sub="Avg monthly net surplus"
            />
          </div>
        </SpotlightGroup>

        {/* Interactive Monthly Plan Simulator */}
        <AnimatePresence mode="wait">
          {hoveredPlanId ? (
            <motion.div
              key={`goal-spot-${hoveredPlanId}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: APPLE_EASE } }}
              exit={{ opacity: 0, y: -4, transition: { duration: 0.18, ease: APPLE_EXIT_EASE } }}
              className="pointer-events-none border-t border-border/60 pt-[13px]"
            >
              <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                Manifestation Insight
              </p>
              <p className="tabular text-[21px] leading-[29px] font-bold tracking-tight text-foreground">
                {hoveredPlanId === "current-fund"
                  ? `${metrics.progressPct}% secured — every surplus rupiah compounds toward the keys.`
                  : hoveredPlanId === "remaining-goal"
                  ? `${fmtIDR(metrics.remaining)} left to buy cash cleanly without debt.`
                  : hoveredPlanId === "target-eta"
                  ? metrics.remaining === 0
                    ? "Target reached — stay patient for a clean unit."
                    : `Saving ${fmtIDR(monthlyPlan)}/mo reaches 100% in ~${metrics.etaMonthsAtPlan} months.`
                  : `Consistent surplus keeps both household peace and dream momentum moving forward.`}
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="goal-simulator"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.28, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.18, ease: APPLE_EXIT_EASE } }}
              className="space-y-[10px] border-t border-border/60 pt-[13px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <span className="text-[12px] tracking-widest text-muted-foreground uppercase">
                  Monthly Set-Aside Plan
                </span>
                <ButtonGroup>
                  {SAVING_PLANS.map((amt) => (
                    <Button
                      key={amt}
                      variant={monthlyPlan === amt ? "default" : "outline"}
                      size="sm"
                      onClick={() => setMonthlyPlan(amt)}
                    >
                      {fmtCompact(amt)}
                    </Button>
                  ))}
                </ButtonGroup>
              </div>
              <p className="text-[13px] leading-[21px] text-muted-foreground">
                &ldquo;Cash, zero riba, zero rush — earned with barakah, enjoyed together with peace of mind.&rdquo;
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
