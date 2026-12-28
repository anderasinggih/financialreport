import { Suspense } from "react"
import { DashboardClient } from "@/components/DashboardClient"

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="py-[89px] text-center text-[13px] leading-[21px] text-muted-foreground">
          Loading report...
        </div>
      }
    >
      <DashboardClient />
    </Suspense>
  )
}
