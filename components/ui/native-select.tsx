"use client"

import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"

interface NativeSelectProps extends React.ComponentProps<"select"> {
  variant?: "outline" | "ghost"
  wrapperClassName?: string
}

export function NativeSelect({
  className,
  wrapperClassName,
  variant = "outline",
  children,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn("relative inline-flex items-center", wrapperClassName)}>
      <select
        className={cn(
          "h-[34px] w-full appearance-none truncate text-[13px] leading-[21px] font-medium text-foreground transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-50",
          variant === "outline"
            ? "rounded-[8px] border border-input bg-background pr-[26px] pl-[13px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
            : "rounded-[5px] border-0 bg-transparent pr-[21px] pl-0 text-muted-foreground hover:text-foreground focus-visible:text-foreground",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute size-[13px] text-muted-foreground",
          variant === "outline" ? "right-[8px]" : "right-[3px]"
        )}
      />
    </div>
  )
}
