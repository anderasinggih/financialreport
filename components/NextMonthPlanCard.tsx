"use client"

import { useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "cn"

interface PlanItem {
  id: string
  text: string
  done: boolean
}

const PLAN_EVENT = "af_plan_change"

function makePlanId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `plan-${String(Math.floor(Math.random() * 1e9))}`
}

function subscribePlan(callback: () => void) {
  window.addEventListener("storage", callback)
  window.addEventListener(PLAN_EVENT, callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener(PLAN_EVENT, callback)
  }
}

export function NextMonthPlanCard({ month }: { month: string }) {
  const storageKey = `af_plan_${month || "default"}`
  const [draft, setDraft] = useState("")

  const raw = useSyncExternalStore(
    subscribePlan,
    () => {
      try {
        return localStorage.getItem(storageKey) || "[]"
      } catch {
        return "[]"
      }
    },
    () => "[]"
  )

  let items: PlanItem[] = []
  try {
    items = JSON.parse(raw) as PlanItem[]
  } catch {
    items = []
  }

  const save = (next: PlanItem[]) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      window.dispatchEvent(new Event(PLAN_EVENT))
    } catch {
      // Ignore storage quota errors
    }
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = draft.trim()
    if (!clean) return
    save([
      ...items,
      {
        id: makePlanId(),
        text: clean,
        done: false,
      },
    ])
    setDraft("")
  }

  const toggle = (id: string) => {
    save(items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)))
  }

  const remove = (id: string) => {
    save(items.filter((it) => it.id !== id))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Next Month Plan</CardTitle>
        <CardDescription>
          Shared action items &amp; spending agreements saved for this review
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-[13px]">
        <form onSubmit={handleAdd} className="flex items-center gap-[8px] print:hidden">
          <Input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="e.g. Cap dining out at Rp2M next month..."
            className="flex-1"
          />
          <Button type="submit" variant="outline" size="sm">
            Add
          </Button>
        </form>

        {items.length === 0 ? (
          <p className="text-[13px] leading-[21px] text-muted-foreground">
            No action items added yet. Write down what to adjust next month after your review.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {items.map((it) => (
              <div
                key={it.id}
                className="flex items-center justify-between gap-[8px] py-[8px]"
              >
                <label className="flex cursor-pointer items-center gap-[8px] text-[13px] leading-[21px]">
                  <input
                    type="checkbox"
                    checked={it.done}
                    onChange={() => toggle(it.id)}
                  />
                  <span
                    className={cn(
                      it.done && "text-muted-foreground line-through"
                    )}
                  >
                    {it.text}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => remove(it.id)}
                  className="cursor-pointer text-[13px] leading-[21px] text-muted-foreground transition-colors hover:text-foreground print:hidden"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
