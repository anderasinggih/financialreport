"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { addTransaction, type DashboardResponse } from "@/lib/api"

interface AddTransactionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  context: DashboardResponse["context"] | undefined
  onSaved: () => Promise<void>
}

export function AddTransactionDialog({
  open,
  onOpenChange,
  context,
  onSaved,
}: AddTransactionDialogProps) {
  const wallets = context?.walletsAndCards || []
  const expCats = context?.categories?.expense || []
  const incCats = context?.categories?.income || []

  const [txType, setTxType] = useState<"expense" | "income">("expense")
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [amount, setAmount] = useState("")
  const [wallet, setWallet] = useState("")
  const [category, setCategory] = useState("")
  const [description, setDescription] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const categories = txType === "income" ? incCats : expCats
  const activeWallet = wallet || wallets[0]?.name || ""
  const activeCategory =
    categories.some((c) => c.key === category) ? category : categories[0]?.key || ""

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const num = Number(amount)
    if (!num || num <= 0) {
      setError("Amount must be greater than 0")
      return
    }
    try {
      setSaving(true)
      await addTransaction({
        type: txType,
        date,
        amount: num,
        wallet_or_card: activeWallet,
        category: activeCategory,
        description: description.trim(),
      })
      setAmount("")
      setDescription("")
      onOpenChange(false)
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save transaction")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[377px]">
        <DialogHeader>
          <DialogTitle className="text-[21px] leading-[21px] font-bold">
            Add Transaction
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="grid gap-[13px] pt-[5px]">
          {error && (
            <p className="rounded-[8px] bg-destructive/10 px-[13px] py-[8px] text-[13px] leading-[21px] text-destructive">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 gap-[13px] sm:grid-cols-2">
            <div className="grid gap-[5px]">
              <Label htmlFor="tx-type">Type</Label>
              <NativeSelect
                id="tx-type"
                wrapperClassName="w-full"
                value={txType}
                onChange={(e) => setTxType((e.target.value as "expense" | "income") || "expense")}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </NativeSelect>
            </div>

            <div className="grid gap-[5px]">
              <Label htmlFor="tx-date">Date</Label>
              <Input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-[13px] sm:grid-cols-2">
            <div className="grid gap-[5px]">
              <Label htmlFor="tx-amount">Amount (Rp)</Label>
              <Input
                id="tx-amount"
                type="number"
                min={1}
                step={1}
                placeholder="50000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-[5px]">
              <Label htmlFor="tx-account">Account</Label>
              <NativeSelect
                id="tx-account"
                wrapperClassName="w-full"
                value={activeWallet}
                onChange={(e) => setWallet(e.target.value)}
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.name}>
                    {w.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="grid gap-[5px]">
            <Label htmlFor="tx-category">Category</Label>
            <NativeSelect
              id="tx-category"
              wrapperClassName="w-full"
              value={activeCategory}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="grid gap-[5px]">
            <Label htmlFor="tx-desc">Note</Label>
            <Input
              id="tx-desc"
              type="text"
              placeholder="e.g. Weekly groceries"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <DialogFooter className="gap-[8px] sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="w-full sm:w-auto" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
