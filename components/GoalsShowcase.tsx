"use client"

import { useMemo, useState } from "react"
import { motion } from "motion/react"
import { BmwShowroom3D } from "@/components/BmwShowroom3D"
import { APPLE_EASE } from "@/components/MotionPrimitives"
import { evaluateBalanceSheetHealth } from "@/lib/analysis"
import type { DashboardResponse } from "@/lib/api"
import { fmtCompact } from "@/lib/format"
import { cn } from "cn"

export type DreamGoalId = "bmw" | "iphone"

interface DreamGoalDef {
  id: DreamGoalId
  eyebrow: string
  name: string
  target: number
  modelUrl: string
  mode: "car" | "product"
  defaultPace: number
  lightLabelOn: string
  lightLabelOff: string
}

const DREAM_GOALS: Record<DreamGoalId, DreamGoalDef> = {
  bmw: {
    id: "bmw",
    eyebrow: "Goal 01",
    name: "BMW F90 2014",
    target: 250_000_000,
    modelUrl: "/models/2018_bmw_m5_f90.glb",
    mode: "car",
    defaultPace: 15_000_000,
    lightLabelOn: "Lights Off",
    lightLabelOff: "Lights On",
  },
  iphone: {
    id: "iphone",
    eyebrow: "Goal 02",
    name: "iPhone 18 Pro",
    target: 24_000_000,
    modelUrl: "/models/apple_iphone_18_pro_black.glb",
    mode: "product",
    defaultPace: 4_000_000,
    lightLabelOn: "Screen Dim",
    lightLabelOff: "Screen On",
  },
}

export function GoalsShowcase({
  data,
  goalId = "bmw",
  keynote = false,
}: {
  data: DashboardResponse
  goalId?: DreamGoalId
  keynote?: boolean
}) {
  const [spinning, setSpinning] = useState(true)
  const [lightsOn, setLightsOn] = useState(true)
  const goal = DREAM_GOALS[goalId]

  const metrics = useMemo(() => {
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
    const etaMonths =
      remaining > 0 ? Math.ceil(remaining / goal.defaultPace) : 0

    return {
      currentBase,
      progressPct,
      remaining,
      etaMonths,
    }
  }, [data, goal.target, goal.defaultPace])

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-black text-zinc-50",
        keynote
          ? "h-dvh min-h-[620px] flex-1"
          : "h-[calc(100dvh-144px)] min-h-[540px] rounded-[13px]"
      )}
    >
      {/* Full-Viewport Pitch-Black 3D Showroom */}
      <div className="absolute inset-0">
        <BmwShowroom3D
          key={goal.id}
          modelUrl={goal.modelUrl}
          mode={goal.mode}
          spinning={spinning}
          lightsOn={lightsOn}
        />
      </div>

      {/* Minimal Floating Top HUD */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-[21px]",
          keynote
            ? "px-[21px] pt-[21px] sm:px-[34px] sm:pt-[34px] lg:px-[55px]"
            : "px-[16px] pt-[16px] sm:px-[24px] sm:pt-[21px]"
        )}
      >
        <div className="space-y-[3px]">
          <p className="text-[11px] tracking-widest text-zinc-400 uppercase">
            {goal.eyebrow}
          </p>
          <h2 className="text-[28px] leading-[32px] font-bold tracking-tight text-white sm:text-[42px] sm:leading-[44px]">
            {goal.name}
          </h2>
          <p className="tabular text-[13px] leading-[21px] font-medium text-zinc-400">
            Target Rp{fmtCompact(goal.target)}
          </p>
        </div>

        <div className="w-[180px] space-y-[5px] text-right sm:w-[220px]">
          <p className="tabular text-[21px] leading-[26px] font-bold text-white sm:text-[28px] sm:leading-[34px]">
            {metrics.progressPct}%
          </p>
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-zinc-800">
            <motion.div
              key={`bar-${goal.id}`}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, metrics.progressPct)}%` }}
              transition={{ duration: 1.0, delay: 0.15, ease: APPLE_EASE }}
              className="h-full rounded-full bg-emerald-400"
            />
          </div>
          <p className="tabular text-[12px] text-zinc-400">
            {fmtCompact(metrics.currentBase)} / {fmtCompact(goal.target)}
          </p>
        </div>
      </div>

      {/* Ultra-Minimal Floating Bottom Line */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-[13px] text-[12px] text-zinc-400",
          keynote
            ? "px-[21px] pb-[76px] sm:px-[34px] sm:pb-[84px] lg:px-[55px]"
            : "px-[16px] pb-[16px] sm:px-[24px] sm:pb-[21px]"
        )}
      >
        <p className="tabular">
          {metrics.remaining === 0
            ? "Fully funded"
            : `${fmtCompact(metrics.remaining)} left · ~${metrics.etaMonths} mo at ${fmtCompact(goal.defaultPace)}/mo`}
        </p>

        <div className="pointer-events-auto flex items-center gap-[16px]">
          <button
            type="button"
            onClick={() => setLightsOn((l) => !l)}
            className="cursor-pointer transition-colors hover:text-white"
          >
            {lightsOn ? goal.lightLabelOn : goal.lightLabelOff}
          </button>
          <button
            type="button"
            onClick={() => setSpinning((s) => !s)}
            className="cursor-pointer transition-colors hover:text-white"
          >
            {spinning ? "Pause" : "Spin"}
          </button>
        </div>
      </div>
    </div>
  )
}
