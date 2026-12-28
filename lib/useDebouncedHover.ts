"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export function useDebouncedHover<T>(
  leaveDelayMs = 500,
  onChange?: (value: T | null) => void,
  isEqual: (a: T, b: T) => boolean = Object.is
) {
  const [hovered, setHovered] = useState<T | null>(null)
  const hoveredRef = useRef<T | null>(null)
  const timerRef = useRef<number | null>(null)
  const onChangeRef = useRef(onChange)
  const isEqualRef = useRef(isEqual)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    isEqualRef.current = isEqual
  }, [isEqual])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const commit = useCallback((next: T | null) => {
    const prev = hoveredRef.current
    const same =
      prev === null && next === null
        ? true
        : prev !== null && next !== null
        ? isEqualRef.current(prev, next)
        : false
    if (same) return
    hoveredRef.current = next
    setHovered(next)
    onChangeRef.current?.(next)
  }, [])

  const onEnter = useCallback(
    (value: T) => {
      clearTimer()
      commit(value)
    },
    [clearTimer, commit]
  )

  const onLeave = useCallback(() => {
    clearTimer()
    if (hoveredRef.current === null) return
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      commit(null)
    }, leaveDelayMs)
  }, [clearTimer, commit, leaveDelayMs])

  const clearNow = useCallback(() => {
    clearTimer()
    commit(null)
  }, [clearTimer, commit])

  return { hovered, onEnter, onLeave, clearNow }
}
