"use client"

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { APPLE_EASE, APPLE_EXIT_EASE } from "@/components/MotionPrimitives"
import { useDebouncedHover } from "@/lib/useDebouncedHover"
import { cn } from "cn"

export interface SpotlightPayload {
  id: string
  label: string
  value: ReactNode
  detail?: ReactNode
  tone?: "positive" | "negative"
}

interface SpotlightContextValue {
  activeId: string | null
  enter: (id: string, payload?: SpotlightPayload) => void
  leave: () => void
  toggle: (id: string, payload?: SpotlightPayload) => void
  clearNow: () => void
}

const SpotlightContext = createContext<SpotlightContextValue | null>(null)

export function SpotlightGroup({
  children,
  delayMs = 500,
  showBanner = false,
  onActiveChange,
  className,
}: {
  children: ReactNode
  delayMs?: number
  showBanner?: boolean
  onActiveChange?: (id: string | null) => void
  className?: string
}) {
  const [payloadMap, setPayloadMap] = useState<Record<string, SpotlightPayload>>({})
  const { hovered, onEnter, onLeave, clearNow } = useDebouncedHover<string>(
    delayMs,
    onActiveChange
  )

  const enter = useCallback(
    (id: string, payload?: SpotlightPayload) => {
      if (payload) {
        setPayloadMap((prev) => ({ ...prev, [id]: payload }))
      }
      onEnter(id)
    },
    [onEnter]
  )

  const toggle = useCallback(
    (id: string, payload?: SpotlightPayload) => {
      if (hovered === id) clearNow()
      else enter(id, payload)
    },
    [hovered, clearNow, enter]
  )

  const ctx = useMemo<SpotlightContextValue>(
    () => ({
      activeId: hovered,
      enter,
      leave: onLeave,
      toggle,
      clearNow,
    }),
    [hovered, enter, onLeave, toggle, clearNow]
  )

  const activePayload = hovered ? payloadMap[hovered] : null

  return (
    <SpotlightContext.Provider value={ctx}>
      <div className="space-y-[13px]" onMouseLeave={onLeave}>
        <div className={className}>{children}</div>
        {showBanner && (
          <AnimatePresence mode="wait">
            {activePayload && activePayload.detail && (
              <motion.div
                key={`spot-banner-${activePayload.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: APPLE_EASE } }}
                exit={{ opacity: 0, y: -4, transition: { duration: 0.2, ease: APPLE_EXIT_EASE } }}
                className="pointer-events-none flex flex-wrap items-baseline justify-between gap-[13px] border-t border-b border-border/60 py-[13px]"
              >
                <div className="min-w-0">
                  <p className="text-[12px] tracking-widest text-muted-foreground uppercase">
                    {activePayload.label} Spotlight
                  </p>
                  <p className="text-[21px] leading-[29px] font-bold tracking-tight text-foreground sm:text-[28px] sm:leading-[34px]">
                    {activePayload.detail}
                  </p>
                </div>
                <p
                  className={cn(
                    "tabular shrink-0 text-[21px] leading-[29px] font-bold tracking-tight sm:text-[34px] sm:leading-[34px]",
                    activePayload.tone === "positive" && "text-emerald-600 dark:text-emerald-400",
                    activePayload.tone === "negative" && "text-red-600 dark:text-red-400"
                  )}
                >
                  {activePayload.value}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </SpotlightContext.Provider>
  )
}

export function useSpotlightItem(id: string) {
  const ctx = useContext(SpotlightContext)
  if (!ctx) return null
  const isActive = ctx.activeId === id
  const isDimmed = ctx.activeId !== null && ctx.activeId !== id
  return {
    isActive,
    isDimmed,
    hasActive: ctx.activeId !== null,
    onEnter: (payload?: SpotlightPayload) => ctx.enter(id, payload),
    onLeave: ctx.leave,
    onToggle: (payload?: SpotlightPayload) => ctx.toggle(id, payload),
  }
}
