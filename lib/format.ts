const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

export function fmtIDR(n: number | null | undefined): string {
  const num = Number(n || 0)
  const abs = Math.abs(Math.round(num)).toLocaleString("en-US")
  return num < 0 ? `-Rp${abs}` : `Rp${abs}`
}

export function fmtCompact(n: number | null | undefined): string {
  const num = Number(n || 0)
  const abs = Math.abs(num)
  const clean = (val: number) => val.toFixed(1).replace(/\.0$/, "")
  if (abs >= 1_000_000_000_000) return `${clean(num / 1_000_000_000_000)}T`
  if (abs >= 1_000_000_000) return `${clean(num / 1_000_000_000)}M`
  if (abs >= 1_000_000) return `${clean(num / 1_000_000)}jt`
  if (abs >= 1_000) return `${Math.round(num / 1_000)}rb`
  return `${Math.round(num)}`
}

export function formatMonthName(ym?: string): string {
  if (!ym || ym.length < 7) return ym || "-"
  const idx = Number(ym.slice(5, 7)) - 1
  return `${MONTH_NAMES[idx] || ym.slice(5, 7)} ${ym.slice(0, 4)}`
}
