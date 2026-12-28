import { Suspense } from "react"
import { LiveTvClient } from "@/components/LiveTvClient"

export default function LiveTvPage() {
  return (
    <Suspense
      fallback={
        <div className="py-[89px] text-center text-[13px] leading-[21px] text-muted-foreground">
          Loading Realtime View...
        </div>
      }
    >
      <LiveTvClient />
    </Suspense>
  )
}
