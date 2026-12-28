"use client"

import { useState } from "react"
import { Pencil, Trash2 } from "lucide-react"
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
import { TransactionTypeBadge } from "@/components/TransactionTypeBadge"
import {
  deleteTransaction,
  updateTransaction,
  type DashboardResponse,
  type TransactionItem,
} from "@/lib/api"
import { fmtIDR } from "@/lib/format"
import { cn } from "cn"

interface TransactionDetailDialogProps {
  transaction: TransactionItem | null
  context: DashboardResponse["context"] | undefined
  onClose: () => void
  onChanged: () => Promise<void>
}

function TransactionDetailBody({
  tx,
  context,
  onClose,
  onChanged,
}: {
  tx: TransactionItem
  context: DashboardResponse["context"] | undefined
  onClose: () => void
  onChanged: () => Promise<void>
}) {
  const categories =
    tx.type === "income"
      ? context?.categories?.income || []
      : context?.categories?.expense || []

  const [mode, setMode] = useState<"view" | "edit">("view")
  const [date, setDate] = useState(tx.date || "")
  const [amount, setAmount] = useState(String(tx.amount ?? ""))
  const [category, setCategory] = useState(tx.category || "")
  const [description, setDescription] = useState(tx.description || "")
  const [excluded, setExcluded] = useState(Boolean(tx.excludedFromReports))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const num = Number(amount)
    if (!num || num <= 0) {
      setError("Amount must be greater than 0")
      return
    }
    try {
      setSaving(true)
      await updateTransaction({
        id: tx.id,
        date,
        amount: num,
        category,
        description: description.trim(),
        exclude_from_reports: excluded,
      })
      onClose()
      await onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update transaction")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setError(null)
    try {
      setSaving(true)
      await deleteTransaction(tx.id)
      onClose()
      await onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete transaction")
      setConfirmDelete(false)
    } finally {
      setSaving(false)
    }
  }

  const hasCategoryOption = categories.some((c) => c.key === category)
  const isIncome = tx.type === "income"
  const signedAmount = `${isIncome ? "+" : "-"}${fmtIDR(tx.amount)}`

  if (mode === "view") {
    return (
      <div className="grid gap-[13px] pt-[5px]">
        <div className="flex flex-wrap items-center justify-between gap-[8px] text-[13px] leading-[21px]">
          <TransactionTypeBadge type={tx.type} excluded={tx.excludedFromReports} />
          <span className="text-muted-foreground">{tx.cardName || "Manual / BCA"}</span>
        </div>

        {error && (
          <p className="rounded-[8px] bg-destructive/10 px-[13px] py-[8px] text-[13px] leading-[21px] text-destructive">
            {error}
          </p>
        )}

        <div className="rounded-[13px] border bg-muted/30 p-[13px]">
          <p
            className={cn(
              "tabular text-[21px] leading-[29px] font-bold tracking-tight sm:text-[26px] sm:leading-[34px]",
              isIncome
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-foreground"
            )}
          >
            {signedAmount}
          </p>
          <p className="mt-[5px] text-[13px] leading-[21px] font-medium text-foreground">
            {tx.description || "-"}
          </p>
        </div>

        <dl className="divide-y divide-border rounded-[13px] border text-[13px] leading-[21px]">
          <div className="flex items-center justify-between gap-[13px] px-[13px] py-[8px]">
            <dt className="text-muted-foreground">Date</dt>
            <dd className="tabular font-medium">{tx.date || "-"}</dd>
          </div>
          <div className="flex items-center justify-between gap-[13px] px-[13px] py-[8px]">
            <dt className="text-muted-foreground">Category</dt>
            <dd className="text-right font-medium">{tx.categoryLabel || tx.category || "-"}</dd>
          </div>
          <div className="flex items-center justify-between gap-[13px] px-[13px] py-[8px]">
            <dt className="text-muted-foreground">Account</dt>
            <dd className="text-right font-medium">{tx.cardName || "Manual / BCA"}</dd>
          </div>
          <div className="flex items-center justify-between gap-[13px] px-[13px] py-[8px]">
            <dt className="text-muted-foreground">Reports</dt>
            <dd className="font-medium">
              {tx.excludedFromReports ? "Excluded" : "Included"}
            </dd>
          </div>
        </dl>

        {confirmDelete ? (
          <div className="grid gap-[13px] rounded-[13px] border border-destructive/40 bg-destructive/10 p-[13px]">
            <div className="space-y-[3px]">
              <p className="text-[13px] leading-[21px] font-semibold text-destructive">
                Delete this transaction?
              </p>
              <p className="text-[13px] leading-[21px] text-muted-foreground">
                This will remove it from Worthful permanently.
              </p>
            </div>
            <div className="flex flex-col-reverse gap-[8px] sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                disabled={saving}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="w-full sm:w-auto"
                disabled={saving}
                onClick={handleDelete}
              >
                {saving ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        ) : (
          <DialogFooter className="flex-col-reverse gap-[8px] sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 />
              Delete
            </Button>

            <div className="flex w-full flex-col-reverse gap-[8px] sm:w-auto sm:flex-row sm:items-center">
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={onClose}
              >
                Close
              </Button>
              <Button
                type="button"
                className="w-full sm:w-auto"
                onClick={() => {
                  setConfirmDelete(false)
                  setError(null)
                  setMode("edit")
                }}
              >
                <Pencil />
                Edit
              </Button>
            </div>
          </DialogFooter>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={handleSave} className="grid gap-[13px] pt-[5px]">
      <div className="flex flex-wrap items-center justify-between gap-[8px] text-[13px] leading-[21px]">
        <TransactionTypeBadge type={tx.type} excluded={excluded} />
        <span className="text-muted-foreground">{tx.cardName || "Manual / BCA"}</span>
      </div>

      {error && (
        <p className="rounded-[8px] bg-destructive/10 px-[13px] py-[8px] text-[13px] leading-[21px] text-destructive">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-[13px] sm:grid-cols-2">
        <div className="grid gap-[5px]">
          <Label htmlFor="edit-date">Date</Label>
          <Input
            id="edit-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        <div className="grid gap-[5px]">
          <Label htmlFor="edit-amount">Amount (Rp)</Label>
          <Input
            id="edit-amount"
            type="number"
            min={1}
            step={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="grid gap-[5px]">
        <Label htmlFor="edit-category">Category</Label>
        <NativeSelect
          id="edit-category"
          wrapperClassName="w-full"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {!hasCategoryOption && category && (
            <option value={category}>{tx.categoryLabel || category}</option>
          )}
          {categories.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="grid gap-[5px]">
        <Label htmlFor="edit-desc">Note</Label>
        <Input
          id="edit-desc"
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />
      </div>

      <label className="flex cursor-pointer items-center gap-[8px] text-[13px] leading-[21px] text-muted-foreground">
        <input
          type="checkbox"
          checked={excluded}
          onChange={(e) => setExcluded(e.target.checked)}
        />
        Exclude from spending reports
      </label>

      <DialogFooter className="flex-col-reverse gap-[8px] sm:flex-row sm:items-center sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          onClick={() => {
            setError(null)
            setDate(tx.date || "")
            setAmount(String(tx.amount ?? ""))
            setCategory(tx.category || "")
            setDescription(tx.description || "")
            setExcluded(Boolean(tx.excludedFromReports))
            setMode("view")
          }}
          disabled={saving}
        >
          Back
        </Button>
        <Button type="submit" className="w-full sm:w-auto" disabled={saving}>
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function TransactionDetailDialog({
  transaction,
  context,
  onClose,
  onChanged,
}: TransactionDetailDialogProps) {
  return (
    <Dialog open={Boolean(transaction)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="pr-[34px] text-[21px] leading-[29px] font-bold">
            Transaction Detail
          </DialogTitle>
        </DialogHeader>

        {transaction && (
          <TransactionDetailBody
            key={transaction.id}
            tx={transaction}
            context={context}
            onClose={onClose}
            onChanged={onChanged}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
