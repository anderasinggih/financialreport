import { createHash, createHmac, timingSafeEqual } from "node:crypto"

export const AUTH_COOKIE_NAME = "anderasinggih_report_session"
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30 // 30 days

function getConfiguredPassword(): string | null {
  const pw = process.env.APP_ACCESS_PASSWORD?.trim()
  return pw && pw.length > 0 ? pw : null
}

function getSigningSecret(): string {
  const explicit = process.env.APP_AUTH_SECRET?.trim()
  if (explicit) return explicit
  const password = getConfiguredPassword() || "dev-fallback-secret"
  return createHash("sha256").update(`worthful-report:${password}`).digest("hex")
}

export function isAuthEnabled(): boolean {
  return getConfiguredPassword() !== null
}

export function verifyAccessPassword(candidate: string): boolean {
  const expected = getConfiguredPassword()
  if (!expected) return true

  const candidateHash = createHash("sha256").update(candidate).digest()
  const expectedHash = createHash("sha256").update(expected).digest()
  return timingSafeEqual(candidateHash, expectedHash)
}

export function createSessionToken(now = Date.now()): string {
  const expiresAt = now + SESSION_TTL_MS
  const payload = `ok.${expiresAt}`
  const sig = createHmac("sha256", getSigningSecret()).update(payload).digest("hex")
  return `${payload}.${sig}`
}

export function verifySessionToken(token?: string | null): boolean {
  if (!isAuthEnabled()) return true
  if (!token) return false

  const parts = token.split(".")
  if (parts.length !== 3 || parts[0] !== "ok") return false

  const expiresAt = Number.parseInt(parts[1], 10)
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false

  const payload = `${parts[0]}.${parts[1]}`
  const expectedSig = createHmac("sha256", getSigningSecret()).update(payload).digest("hex")
  const providedBuf = Buffer.from(parts[2], "utf8")
  const expectedBuf = Buffer.from(expectedSig, "utf8")
  if (providedBuf.length !== expectedBuf.length) return false

  return timingSafeEqual(providedBuf, expectedBuf)
}
