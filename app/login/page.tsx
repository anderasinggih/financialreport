"use client"

import { Suspense, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const rawNext = searchParams.get("next")
  const nextPath =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/"

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!password) {
      setError("Please enter the password.")
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        setError(data.error || "Incorrect password.")
        setSubmitting(false)
        return
      }

      router.replace(nextPath)
      router.refresh()
    } catch {
      setError("Connection error. Please try again.")
      setSubmitting(false)
    }
  }

  return (
    <Card className="w-full max-w-[377px]">
      <CardHeader className="gap-[8px]">
        <CardTitle className="text-[21px] leading-[29px] tracking-tight">
          Anderasinggih Financial Report
        </CardTitle>
        <CardDescription>Enter password to view financial report.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-[21px]">
          <div className="flex flex-col gap-[8px]">
            <Label htmlFor="report-password">Password</Label>
            <Input
              id="report-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error)}
            />
            {error && (
              <p className="text-[13px] leading-[21px] text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? "Verifying..." : "Open Report"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-[21px] py-[34px]">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  )
}
