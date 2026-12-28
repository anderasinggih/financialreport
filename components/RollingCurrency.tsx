"use client"

import { motion } from "motion/react"
import { APPLE_EASE } from "@/components/MotionPrimitives"
import { fmtIDR } from "@/lib/format"
import { cn } from "cn"

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

function RollingDigit({
  digit,
  delay,
  fast,
}: {
  digit: number
  delay: number
  fast?: boolean
}) {
  return (
    <span className="relative inline-block h-[1em] w-[0.6em] overflow-hidden align-baseline">
      <motion.span
        className="flex flex-col"
        initial={false}
        animate={{ y: `${-digit * 10}%` }}
        transition={{ duration: fast ? 0.42 : 1.05, delay, ease: APPLE_EASE }}
      >
        {DIGITS.map((d) => (
          <span
            key={d}
            className="flex h-[1em] items-center justify-center leading-none"
          >
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  )
}

export function RollingIDR({
  value,
  signed = false,
  fast = false,
  className,
}: {
  value: number | null | undefined
  signed?: boolean
  fast?: boolean
  className?: string
}) {
  const num = Number(value || 0)
  const formatted = signed && num > 0 ? `+${fmtIDR(num)}` : fmtIDR(num)
  const chars = formatted.split("")

  return (
    <span
      className={cn("tabular inline-flex items-baseline whitespace-nowrap", className)}
      aria-label={formatted}
    >
      {chars.map((ch, idx) => {
        const keyFromRight = chars.length - idx
        if (ch >= "0" && ch <= "9") {
          return (
            <RollingDigit
              key={`d-${keyFromRight}`}
              digit={Number(ch)}
              delay={idx * (fast ? 0.01 : 0.025)}
              fast={fast}
            />
          )
        }
        return (
          <span key={`s-${keyFromRight}-${ch}`} className="inline-block leading-none">
            {ch}
          </span>
        )
      })}
    </span>
  )
}
