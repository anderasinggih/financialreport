"use client"

import { Badge } from "@/components/ui/badge"

export function TransactionTypeBadge({
  type,
  excluded,
}: {
  type: "income" | "expense"
  excluded?: boolean
}) {
  if (excluded) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        Excluded
      </Badge>
    )
  }

  if (type === "income") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/15 dark:text-emerald-400"
      >
        + Income
      </Badge>
    )
  }

  return (
    <Badge
      variant="outline"
      className="border-red-500/25 bg-red-500/10 text-red-700 dark:border-red-400/25 dark:bg-red-400/15 dark:text-red-400"
    >
      - Expense
    </Badge>
  )
}
