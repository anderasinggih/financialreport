"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export function useDebouncedHover<T>(
  leaveDelayMs = 500,
  onChange?: (value: T | null) => void
) {
  const [hovered, setHovered] = useState<T | null>(null)
  const timerRef = useRef<number | null>(null)
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const onEnter = useCallback(
    (value: T) => {
      clearTimer()
      setHovered(value)
      onChangeRef.current?.(value)
    },
    [clearTimer]
  )

  const onLeave = useCallback(() => {
    clearTimer()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      setHovered(null)
      onChangeRef.current?.(null)
    }, leaveDelayMs)
  }, [clearTimer, leaveDelayMs])

  const clearNow = useCallback(() => {
    clearTimer()
    setHovered(null)
    onChangeRef.current?.(null)
  }, [clearTimer])

  return { hovered, onEnter, onLeave, clearNow }
}
