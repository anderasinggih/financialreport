"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { useDebouncedHover } from "@/lib/useDebouncedHover"

interface SpotlightContextValue {
  activeId: string | null
  enter: (id: string) => void
  leave: () => void
  toggle: (id: string) => void
  clearNow: () => void
}

const SpotlightContext = createContext<SpotlightContextValue | null>(null)

export function SpotlightGroup({
  children,
  delayMs = 500,
  onActiveChange,
  className,
}: {
  children: ReactNode
  delayMs?: number
  onActiveChange?: (id: string | null) => void
  className?: string
}) {
  const { hovered, onEnter, onLeave, clearNow } = useDebouncedHover<string>(
    delayMs,
    onActiveChange
  )

  const ctx = useMemo<SpotlightContextValue>(
    () => ({
      activeId: hovered,
      enter: onEnter,
      leave: onLeave,
      toggle: (id: string) => {
        if (hovered === id) clearNow()
        else onEnter(id)
      },
      clearNow,
    }),
    [hovered, onEnter, onLeave, clearNow]
  )

  return (
    <SpotlightContext.Provider value={ctx}>
      <div className={className} onMouseLeave={onLeave}>
        {children}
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
    onEnter: () => ctx.enter(id),
    onLeave: ctx.leave,
    onToggle: () => ctx.toggle(id),
  }
}
