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

interface DreamGoalDef {
  id: "bmw" | "iphone"
  name: string
  shortLabel: string
  target: number
  modelUrl: string
  mode: "car" | "product"
  plans: number[]
  defaultPlan: number
  lightLabelOn: string
  lightLabelOff: string
  tagline: string
}

const DREAM_GOALS: DreamGoalDef[] = [
  {
    id: "bmw",
    name: "BMW F90 2014",
    shortLabel: "BMW F90 · 250jt",
    target: 250_000_000,
    modelUrl: "/models/2018_bmw_m5_f90.glb",
    mode: "car",
    plans: [5_000_000, 10_000_000, 15_000_000, 20_000_000],
    defaultPlan: 15_000_000,
    lightLabelOn: "Lights Off",
    lightLabelOff: "Lights On",
    tagline: "Cash, zero debt, zero rush — earned with barakah and enjoyed together.",
  },
  {
    id: "iphone",
    name: "iPhone 18 Pro",
    shortLabel: "iPhone 18 Pro · 24jt",
    target: 24_000_000,
    modelUrl: "/models/apple_iphone_18_pro_black.glb",
    mode: "product",
    plans: [2_000_000, 4_000_000, 6_000_000, 8_000_000],
    defaultPlan: 4_000_000,
    lightLabelOn: "Screen Dim",
    lightLabelOff: "Screen On",
    tagline: "Upgrading clean out of real surplus without touching emergency reserves.",
  },
]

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
        "pointer-events-auto origin-left cursor-default space-y-[3px] transition-all duration-500 ease-out",
        isDimmed && "scale-[0.98] opacity-20",
        isActive && "z-10 scale-[1.06]"
      )}
    >
      <p className="text-[11px] leading-[16px] tracking-widest text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "tabular text-[21px] leading-[26px] font-bold tracking-tight sm:text-[28px] sm:leading-[34px]",
          tone === "positive" && "text-emerald-600 dark:text-emerald-400",
          tone === "negative" && "text-red-600 dark:text-red-400"
        )}
      >
        {value}
      </p>
      <p className="text-[12px] leading-[18px] text-muted-foreground">{sub}</p>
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
  const [goalId, setGoalId] = useState<DreamGoalDef["id"]>("bmw")
  const [plansByGoal, setPlansByGoal] = useState<Record<string, number>>({
    bmw: 15_000_000,
    iphone: 4_000_000,
  })
  const [hoveredPlanId, setHoveredPlanId] = useState<string | null>(null)
  const [spinning, setSpinning] = useState(true)
  const [lightsOn, setLightsOn] = useState(true)

  const goal = DREAM_GOALS.find((g) => g.id === goalId) || DREAM_GOALS[0]
  const monthlyPlan = plansByGoal[goal.id] ?? goal.defaultPlan
  const combinedTotal = DREAM_GOALS.reduce((a, b) => a + b.target, 0)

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
      Number(((currentBase / goal.target) * 100).toFixed(1))
    )
    const remaining = Math.max(0, goal.target - currentBase)
    const activeMonths = annual.months.filter(
      (m) => Number(m.total || 0) > 0 || Number(m.incomeTotal || 0) > 0
    ).length
    const avgMonthlyNet =
      activeMonths > 0 ? Math.round(annual.net / activeMonths) : 0
    const etaMonthsAtPlan =
      remaining > 0 && monthlyPlan > 0 ? Math.ceil(remaining / monthlyPlan) : 0

    return {
      currentBase,
      progressPct,
      remaining,
      avgMonthlyNet,
      etaMonthsAtPlan,
    }
  }, [data, goal.target, monthlyPlan])

  const etaHeadline =
    metrics.remaining === 0 ? "Goal Funded" : `${metrics.etaMonthsAtPlan} Months`

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden",
        keynote
          ? "h-dvh min-h-[620px] flex-1"
          : "h-[calc(100dvh-144px)] min-h-[560px]"
      )}
    >
      {/* Full-Viewport Interactive 3D Showroom Background */}
      <div className="absolute inset-0">
        <BmwShowroom3D
          key={goal.id}
          isDark={isDark}
          modelUrl={goal.modelUrl}
          mode={goal.mode}
          spinning={spinning}
          lightsOn={lightsOn}
        />
      </div>

      {/* Floating Top HUD (Left Title + Goal Switcher + Right Live Progress) */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-[21px] bg-gradient-to-b from-background/85 via-background/35 to-transparent pb-[34px]",
          keynote
            ? "px-[21px] pt-[21px] sm:px-[34px] sm:pt-[34px] lg:px-[55px]"
            : "px-[8px] pt-[8px] sm:px-[21px] sm:pt-[13px]"
        )}
      >
        <div className="space-y-[8px]">
          <div className="pointer-events-auto flex flex-wrap items-center gap-[10px]">
            <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
              Vision &amp; Manifestation
            </p>
            <ButtonGroup>
              {DREAM_GOALS.map((g) => (
                <Button
                  key={g.id}
                  variant={goal.id === g.id ? "default" : "outline"}
                  size="sm"
                  onClick={() => setGoalId(g.id)}
                >
                  {g.shortLabel}
                </Button>
              ))}
            </ButtonGroup>
          </div>
          <h2 className="text-[34px] leading-[34px] font-bold tracking-tight sm:text-[55px] sm:leading-[55px]">
            {goal.name}
          </h2>
          <p className="tabular text-[16px] leading-[24px] font-medium text-muted-foreground sm:text-[21px] sm:leading-[29px]">
            Target Cash Goal ·{" "}
            <span className="font-semibold text-foreground">
              {fmtIDR(goal.target)} ({fmtCompact(goal.target)})
            </span>
          </p>
        </div>

        <div className="w-full max-w-[340px] space-y-[8px]">
          <div className="flex items-baseline justify-between gap-[13px] text-[13px] leading-[21px]">
            <span className="font-semibold text-foreground">
              Live Progress ({metrics.progressPct}%)
            </span>
            <span className="tabular text-muted-foreground">
              {fmtCompact(metrics.currentBase)} / {fmtCompact(goal.target)}
            </span>
          </div>
          <div className="h-[8px] w-full overflow-hidden rounded-full bg-muted/80">
            <motion.div
              key={`bar-${goal.id}`}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, metrics.progressPct)}%` }}
              transition={{ duration: 1.15, delay: 0.15, ease: APPLE_EASE }}
              className="h-full rounded-full bg-emerald-500"
            />
          </div>
          <p className="tabular text-[12px] text-muted-foreground">
            {metrics.remaining === 0
              ? `Fully funded · Combined wishlist pool ${fmtCompact(combinedTotal)}`
              : `Still ${fmtIDR(metrics.remaining)} away · Pool ${fmtCompact(combinedTotal)}`}
          </p>
        </div>
      </div>

      {/* Floating Bottom HUD (Metrics + Monthly Set-Aside Simulator + Camera Controls) */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 z-10 space-y-[13px] bg-gradient-to-t from-background/90 via-background/45 to-transparent pt-[48px]",
          keynote
            ? "px-[21px] pb-[76px] sm:px-[34px] sm:pb-[84px] lg:px-[55px]"
            : "px-[8px] pb-[13px] sm:px-[21px] sm:pb-[21px]"
        )}
      >
        <SpotlightGroup onActiveChange={setHoveredPlanId}>
          <div className="grid grid-cols-2 gap-[13px] sm:gap-[21px] lg:grid-cols-4">
            <GoalMetricTile
              id="current-fund"
              label="Current Position"
              value={<RollingIDR value={metrics.currentBase} fast />}
              sub="Liquid cash & net worth"
              tone="positive"
            />
            <GoalMetricTile
              id="remaining-goal"
              label="Remaining Target"
              value={<RollingIDR value={metrics.remaining} fast />}
              sub={`Towards ${fmtCompact(goal.target)}`}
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
              value={<RollingIDR value={Math.max(0, metrics.avgMonthlyNet)} fast />}
              sub="Avg monthly net surplus"
            />
          </div>
        </SpotlightGroup>

        <AnimatePresence mode="wait">
          {hoveredPlanId ? (
            <motion.div
              key={`goal-spot-${hoveredPlanId}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.25, ease: APPLE_EASE } }}
              exit={{ opacity: 0, y: -4, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
              className="border-t border-border/60 pt-[10px]"
            >
              <p className="tabular text-[21px] leading-[28px] font-bold tracking-tight text-foreground sm:text-[26px]">
                {hoveredPlanId === "current-fund"
                  ? `${metrics.progressPct}% funded toward ${goal.name} — every surplus rupiah compounds.`
                  : hoveredPlanId === "remaining-goal"
                  ? `${fmtIDR(metrics.remaining)} remaining to buy ${goal.name} cash with zero debt.`
                  : hoveredPlanId === "target-eta"
                  ? metrics.remaining === 0
                    ? `${goal.name} target reached — stay selective and peaceful.`
                    : `Saving ${fmtIDR(monthlyPlan)}/mo reaches ${goal.name} in ~${metrics.etaMonthsAtPlan} months.`
                  : goal.tagline}
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="goal-controls"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.25, ease: APPLE_EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.16, ease: APPLE_EXIT_EASE } }}
              className="flex flex-wrap items-center justify-between gap-[13px] border-t border-border/60 pt-[10px]"
            >
              <div className="pointer-events-auto flex flex-wrap items-center gap-[10px]">
                <span className="text-[11px] tracking-widest text-muted-foreground uppercase">
                  Monthly Set-Aside
                </span>
                <ButtonGroup>
                  {goal.plans.map((amt) => (
                    <Button
                      key={amt}
                      variant={monthlyPlan === amt ? "default" : "outline"}
                      size="sm"
                      onClick={() =>
                        setPlansByGoal((prev) => ({ ...prev, [goal.id]: amt }))
                      }
                    >
                      {fmtCompact(amt)}
                    </Button>
                  ))}
                </ButtonGroup>
              </div>

              <div className="pointer-events-auto flex items-center gap-[16px] text-[12px] text-muted-foreground">
                <span className="hidden sm:inline">Drag anywhere to orbit 360°</span>
                <button
                  type="button"
                  onClick={() => setLightsOn((l) => !l)}
                  className="cursor-pointer font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {lightsOn ? goal.lightLabelOn : goal.lightLabelOff}
                </button>
                <button
                  type="button"
                  onClick={() => setSpinning((s) => !s)}
                  className="cursor-pointer font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {spinning ? "Pause Rotation" : "Auto Rotate"}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
