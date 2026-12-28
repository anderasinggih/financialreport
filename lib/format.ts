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
  if (Math.abs(num) >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`
  if (Math.abs(num) >= 1_000) return `${Math.round(num / 1_000)}K`
  return `${num}`
}

export function formatMonthName(ym?: string): string {
  if (!ym || ym.length < 7) return ym || "-"
  const idx = Number(ym.slice(5, 7)) - 1
  return `${MONTH_NAMES[idx] || ym.slice(5, 7)} ${ym.slice(0, 4)}`
}
