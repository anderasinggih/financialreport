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
import { TransactionTypeBadge } from "@/components/TransactionTypeBadge"
import {
  deleteTransaction,
  updateTransaction,
  type DashboardResponse,
  type TransactionItem,
} from "@/lib/api"

interface TransactionDetailDialogProps {
  transaction: TransactionItem | null
  context: DashboardResponse["context"] | undefined
  onClose: () => void
  onChanged: () => Promise<void>
}

function TransactionDetailForm({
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
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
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

  return (
    <form onSubmit={handleSave} className="grid gap-[13px] pt-[5px]">
      <div className="flex flex-wrap items-center justify-between gap-[8px] text-[13px] leading-[21px]">
        <TransactionTypeBadge type={tx.type} excluded={excluded} />
        <span className="text-muted-foreground">
          {tx.cardName || "Manual / BCA"}
        </span>
      </div>

      {error && (
        <p className="rounded-[8px] bg-destructive/10 px-[13px] py-[8px] text-[13px] leading-[21px] text-destructive">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-[13px]">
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

      <DialogFooter className="flex-row items-center justify-between sm:justify-between">
        <Button
          type="button"
          variant={confirmDelete ? "destructive" : "ghost"}
          size="sm"
          disabled={saving}
          onClick={handleDelete}
        >
          {confirmDelete ? "Confirm Delete" : "Delete"}
        </Button>

        <div className="flex items-center gap-[8px]">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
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
      <DialogContent className="sm:max-w-[377px]">
        <DialogHeader>
          <DialogTitle className="text-[21px] leading-[21px] font-bold">
            Transaction Detail
          </DialogTitle>
        </DialogHeader>

        {transaction && (
          <TransactionDetailForm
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
