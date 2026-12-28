"use client"

import { motion } from "motion/react"
import type { ReactNode } from "react"

// Cinematic Apple Keynote velocity: decisive launch, long silky deceleration
export const APPLE_EASE = [0.16, 1, 0.3, 1] as const
export const APPLE_EXIT_EASE = [0.4, 0, 0.6, 1] as const

export function PageReveal({
  children,
  zoom = false,
  className,
}: {
  children: ReactNode
  zoom?: boolean
  className?: string
}) {
  return (
    <motion.div
      initial={
        zoom
          ? { opacity: 0, scale: 0.94, y: 21 }
          : { opacity: 0, y: 13 }
      }
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={
        zoom
          ? { opacity: 0, scale: 1.03 }
          : { opacity: 0, y: -13 }
      }
      transition={{ duration: zoom ? 0.85 : 0.65, ease: APPLE_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function ChartReveal({
  children,
  mode = "wipe",
  delay = 0.18,
  className,
}: {
  children: ReactNode
  mode?: "wipe" | "bloom"
  delay?: number
  className?: string
}) {
  if (mode === "bloom") {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 21 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{
          opacity: 0,
          scale: 0.96,
          transition: { duration: 0.38, ease: APPLE_EXIT_EASE },
        }}
        transition={{ duration: 1.15, delay, ease: APPLE_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    )
  }

  // Slow, deliberate left-to-right curve/bar draw on enter, clean sweep on exit
  return (
    <motion.div
      initial={{
        opacity: 0.15,
        clipPath: "inset(-10% 100% -10% -5%)",
      }}
      animate={{
        opacity: 1,
        clipPath: "inset(-10% -5% -10% -5%)",
      }}
      exit={{
        opacity: 0,
        clipPath: "inset(-10% -5% -10% 100%)",
        transition: { duration: 0.42, ease: APPLE_EXIT_EASE },
      }}
      transition={{
        clipPath: { duration: 1.45, delay, ease: APPLE_EASE },
        opacity: { duration: 0.55, delay, ease: APPLE_EASE },
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerGroup({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="exit"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.11,
            delayChildren: 0.08,
          },
        },
        exit: {
          transition: {
            staggerChildren: 0.04,
            staggerDirection: -1,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 21 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.72, ease: APPLE_EASE },
        },
        exit: {
          opacity: 0,
          y: -13,
          transition: { duration: 0.32, ease: APPLE_EXIT_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}
