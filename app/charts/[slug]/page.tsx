import { Suspense } from "react"
import { ChartExpandClient } from "@/components/ChartExpandClient"

export default async function ChartDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  return (
    <Suspense
      fallback={
        <div className="py-[89px] text-center text-[13px] leading-[21px] text-muted-foreground">
          Loading chart analysis...
        </div>
      }
    >
      <ChartExpandClient slug={slug} />
    </Suspense>
  )
}
