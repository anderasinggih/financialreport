"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AddTransactionDialog } from "@/components/AddTransactionDialog"
import { GoalsShowcase } from "@/components/GoalsShowcase"
import { KeynoteDeck } from "@/components/KeynoteDeck"
import { PageReveal } from "@/components/MotionPrimitives"
import { TransactionDetailDialog } from "@/components/TransactionDetailDialog"
import {
  AnnualSlide,
  ExecutiveSlide,
  LedgerSlide,
  MonthlySlide,
  type LedgerFilters,
} from "@/components/ReportSlides"
import {
  getDashboard,
  getTransactions,
  type DashboardResponse,
  type TransactionItem,
  type TransactionsResponse,
} from "@/lib/api"
import { formatMonthName } from "@/lib/format"
import { useIsClient } from "@/lib/useClient"

const SLIDES = ["0", "1", "2", "3", "4", "5"] as const
const DEFAULT_FILTERS: LedgerFilters = {
  q: "",
  category: "",
  wallet: "",
  type: "",
  includeExcluded: false,
  allMonths: false,
}

export function DashboardClient() {
  const searchParams = useSearchParams()
  const initialMonth = searchParams.get("month") || ""
  const initialTab = searchParams.get("tab") || "0"
  const initialCat = searchParams.get("category") || ""

  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useIsClient()
  const isDark = mounted && resolvedTheme === "dark"
  const toggleTheme = () => setTheme(isDark ? "light" : "dark")

  const [slide, setSlide] = useState<string>(
    SLIDES.includes(initialTab as (typeof SLIDES)[number]) ? initialTab : "0"
  )
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [month, setMonth] = useState(initialMonth)
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null)
  const [txData, setTxData] = useState<TransactionsResponse | null>(null)
  const [filters, setFilters] = useState<LedgerFilters>(() => ({
    ...DEFAULT_FILTERS,
    category: initialCat,
  }))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [txModalOpen, setTxModalOpen] = useState(false)
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null)

  const loadAll = useCallback(
    async (
      targetMonth: string,
      activeFilters: LedgerFilters,
      forceFresh = false,
      silent = false
    ) => {
      try {
        if (!silent) setLoading(true)
        setError(null)
        const dash = await getDashboard(targetMonth || undefined, forceFresh)
        setDashboard(dash)
        const resolvedMonth = targetMonth || dash.activeMonth
        if (!targetMonth) setMonth(resolvedMonth)

        const params = new URLSearchParams()
        if (!activeFilters.allMonths && resolvedMonth) params.set("month", resolvedMonth)
        if (activeFilters.category) params.set("category", activeFilters.category)
        if (activeFilters.wallet) params.set("wallet", activeFilters.wallet)
        if (activeFilters.type) params.set("type", activeFilters.type)
        if (activeFilters.q.trim()) params.set("q", activeFilters.q.trim())
        if (activeFilters.includeExcluded) params.set("include_excluded", "true")
        params.set("limit", "100")

        const txs = await getTransactions(params)
        setTxData(txs)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load Worthful data")
      } finally {
        if (!silent) setLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    const startId = window.setTimeout(() => {
      void loadAll(initialMonth, { ...DEFAULT_FILTERS, category: initialCat })
    }, 0)
    return () => window.clearTimeout(startId)
  }, [loadAll, initialMonth, initialCat])

  // Auto-sync with backend 1-minute live snapshot
  useEffect(() => {
    const id = window.setInterval(() => {
      loadAll(month, filters, false, true)
    }, 60_000)
    return () => window.clearInterval(id)
  }, [loadAll, month, filters])

  const updateFilters = useCallback(
    async (patch: Partial<LedgerFilters>) => {
      const next = { ...filters, ...patch }
      setFilters(next)
      const params = new URLSearchParams()
      if (!next.allMonths && month) params.set("month", month)
      if (next.category) params.set("category", next.category)
      if (next.wallet) params.set("wallet", next.wallet)
      if (next.type) params.set("type", next.type)
      if (next.q.trim()) params.set("q", next.q.trim())
      if (next.includeExcluded) params.set("include_excluded", "true")
      params.set("limit", "100")
      try {
        const txs = await getTransactions(params)
        setTxData(txs)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to filter transactions")
      }
    },
    [filters, month]
  )

  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement && !isFullscreen) {
      try {
        await document.documentElement.requestFullscreen?.()
      } catch {
        // Fallback CSS presentation mode
      }
      setIsFullscreen(true)
    } else {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.()
      }
      setIsFullscreen(false)
    }
  }, [isFullscreen])

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener("fullscreenchange", onFsChange)
    return () => document.removeEventListener("fullscreenchange", onFsChange)
  }, [])

  useEffect(() => {
    if (isFullscreen) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest("input, select, textarea") || txModalOpen || selectedTx) return
      const idx = Number(slide)
      if (e.key === "ArrowRight" && idx < SLIDES.length - 1) setSlide(String(idx + 1))
      if (e.key === "ArrowLeft" && idx > 0) setSlide(String(idx - 1))
      if (e.key.toLowerCase() === "f") toggleFullscreen()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [slide, txModalOpen, selectedTx, isFullscreen, toggleFullscreen])

  const months = dashboard?.monthlyBreakdowns || []
  const initialDeckSlide =
    slide === "1"
      ? 4
      : slide === "2"
      ? 9
      : slide === "4"
      ? 14
      : slide === "5"
      ? 15
      : 0

  if (isFullscreen && dashboard) {
    return (
      <KeynoteDeck
        data={dashboard}
        initialSlide={initialDeckSlide}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onExit={toggleFullscreen}
      />
    )
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="w-full px-[13px] py-[13px] pb-[34px] sm:px-[21px] sm:py-[21px] lg:px-[34px]">
        <header className="mb-[21px] flex flex-col gap-[13px] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[21px] leading-[21px] font-bold tracking-tight">
                Anderasinggih Financial Report
              </h1>
              <p className="mt-[5px] text-[13px] leading-[21px] text-muted-foreground">
                {dashboard
                  ? `Worthful data · As of ${dashboard.summary.asOfDate || "-"}${
                      dashboard.fetchedAtMs
                        ? ` · Synced ${new Date(dashboard.fetchedAtMs).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}`
                        : ""
                    }`
                  : "Connecting to Worthful MCP..."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-[8px] print:hidden">
              {months.length > 0 && (
                <NativeSelect
                  aria-label="Select month"
                  wrapperClassName="w-[144px]"
                  value={month || dashboard?.activeMonth || ""}
                  onChange={(e) => {
                    const next = e.target.value
                    setMonth(next)
                    loadAll(next, { ...filters, allMonths: false })
                    setFilters((f) => ({ ...f, allMonths: false }))
                  }}
                >
                  {months.map((m) => (
                    <option key={m.month} value={m.month}>
                      {formatMonthName(m.month)}
                    </option>
                  ))}
                </NativeSelect>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={toggleTheme}
                aria-label="Toggle light or dark theme"
              >
                {isDark ? "Light" : "Dark"}
              </Button>

              <Link href="/live">
                <Button variant="outline" size="sm">
                  Realtime View
                </Button>
              </Link>

              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                Save PDF
              </Button>

              <Button variant="outline" size="sm" onClick={toggleFullscreen}>
                Fullscreen
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => loadAll(month, filters, true)}
                disabled={loading}
              >
                {loading ? "Syncing" : "Refresh"}
              </Button>

              <Button size="sm" onClick={() => setTxModalOpen(true)}>
                Add
              </Button>
            </div>
          </header>

        {error && (
          <div className="mb-[13px] rounded-[8px] border border-destructive/40 bg-destructive/10 px-[13px] py-[8px] text-[13px] leading-[21px] text-destructive">
            {error}
          </div>
        )}

        {!dashboard ? (
          <div className="py-[89px] text-center text-[13px] leading-[21px] text-muted-foreground">
            Loading report from Worthful MCP...
          </div>
        ) : (
          <Tabs value={slide} onValueChange={(v) => setSlide(String(v))}>
            {!isFullscreen && (
              <TabsList
                variant="line"
                className="mb-[21px] h-[34px] w-full justify-start gap-[13px] overflow-x-auto rounded-none border-b border-border bg-transparent p-0 sm:gap-[21px] print:hidden"
              >
                <TabsTrigger value="0" className="flex-none px-0 pb-[8px] text-[13px]">
                  Overview
                </TabsTrigger>
                <TabsTrigger value="1" className="flex-none px-0 pb-[8px] text-[13px]">
                  Monthly
                </TabsTrigger>
                <TabsTrigger value="2" className="flex-none px-0 pb-[8px] text-[13px]">
                  Annual
                </TabsTrigger>
                <TabsTrigger value="3" className="flex-none px-0 pb-[8px] text-[13px]">
                  Transactions
                </TabsTrigger>
                <TabsTrigger value="4" className="flex-none px-0 pb-[8px] text-[13px]">
                  BMW F90
                </TabsTrigger>
                <TabsTrigger value="5" className="flex-none px-0 pb-[8px] text-[13px]">
                  iPhone 18 Pro
                </TabsTrigger>
              </TabsList>
            )}

            <TabsContent value="0" className="mt-0">
              <ExecutiveSlide
                data={dashboard}
                onSelectCategory={(catKey) => {
                  setSlide("3")
                  updateFilters({ category: catKey, allMonths: false })
                }}
              />
            </TabsContent>

            <TabsContent value="1" className="mt-0">
              <MonthlySlide
                data={dashboard}
                onSelectCategory={(catKey) => {
                  setSlide("3")
                  updateFilters({ category: catKey, allMonths: false })
                }}
              />
            </TabsContent>

            <TabsContent value="2" className="mt-0">
              <AnnualSlide
                data={dashboard}
                onSelectMonth={(nextMonth) => {
                  setMonth(nextMonth)
                  setSlide("1")
                  loadAll(nextMonth, { ...filters, allMonths: false })
                  setFilters((f) => ({ ...f, allMonths: false }))
                }}
              />
            </TabsContent>

            <TabsContent value="3" className="mt-0">
              <LedgerSlide
                data={dashboard}
                txData={txData}
                filters={filters}
                isFullscreen={false}
                onFilterChange={updateFilters}
                onResetFilters={() => updateFilters(DEFAULT_FILTERS)}
                onSelectTransaction={(tx) => setSelectedTx(tx)}
              />
            </TabsContent>

            <TabsContent value="4" className="mt-0">
              <PageReveal>
                <GoalsShowcase data={dashboard} goalId="bmw" />
              </PageReveal>
            </TabsContent>

            <TabsContent value="5" className="mt-0">
              <PageReveal>
                <GoalsShowcase data={dashboard} goalId="iphone" />
              </PageReveal>
            </TabsContent>
          </Tabs>
        )}
      </div>

      <AddTransactionDialog
        open={txModalOpen}
        onOpenChange={setTxModalOpen}
        context={dashboard?.context}
        onSaved={() => loadAll(month, filters, true)}
      />

      <TransactionDetailDialog
        transaction={selectedTx}
        context={dashboard?.context}
        onClose={() => setSelectedTx(null)}
        onChanged={() => loadAll(month, filters, true)}
      />
    </div>
  )
}
