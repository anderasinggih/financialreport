interface JsonRpcResponse {
  id?: number | string
  result?: {
    isError?: boolean
    structuredContent?: unknown
    content?: Array<{ type?: string; text?: string }>
  }
  error?: { code?: number; message?: string }
}

const g = globalThis as typeof globalThis & {
  __worthfulSession?: { sessionId: string | null; initPromise: Promise<string | null> | null }
  __worthfulReqId?: number
}

function getConfig() {
  const url = (process.env.WORTHFUL_MCP_URL || "https://worthful.app/api/mcp").trim()
  const rawToken = (process.env.WORTHFUL_MCP_TOKEN || "").trim()
  const token = rawToken.replace(/^Bearer\s+/i, "")
  if (!token) {
    throw new Error("WORTHFUL_MCP_TOKEN is not configured in .env.local")
  }
  return { url, token }
}

function parseMcpBody(raw: string): JsonRpcResponse {
  const trimmed = raw.trim()
  if (!trimmed) throw new Error("Empty MCP response body")

  // Direct JSON response
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed) as JsonRpcResponse
  }

  // Streamable HTTP SSE (`event: message\ndata: {...}`)
  const dataLines = trimmed
    .split(/\r?\n/)
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim())
    .filter((l) => l && l !== "[DONE]")

  for (let i = dataLines.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(dataLines[i]) as JsonRpcResponse
      if (parsed && (parsed.result !== undefined || parsed.error !== undefined)) {
        return parsed
      }
    } catch {
      // Keep scanning SSE chunks
    }
  }
  throw new Error("Unable to parse MCP HTTP response")
}

function extractJsonFromText(text: string): unknown {
  const t = text.trim()
  try {
    return JSON.parse(t)
  } catch {
    // Check fenced json block
  }
  const fenceStart = t.indexOf("```json")
  if (fenceStart !== -1) {
    const rest = t.slice(fenceStart + 7)
    const fenceEnd = rest.indexOf("```")
    if (fenceEnd !== -1) {
      return JSON.parse(rest.slice(0, fenceEnd).trim())
    }
  }
  const brace = t.indexOf("{")
  if (brace !== -1) {
    return JSON.parse(t.slice(brace))
  }
  throw new Error("MCP response did not contain valid JSON")
}

async function postJsonRpc(
  method: string,
  params: Record<string, unknown> | undefined,
  sessionId: string | null,
  isNotification = false
): Promise<{ json: JsonRpcResponse | null; sessionId: string | null }> {
  const { url, token } = getConfig()
  g.__worthfulReqId = (g.__worthfulReqId || 0) + 1
  const payload: Record<string, unknown> = {
    jsonrpc: "2.0",
    method,
    ...(params ? { params } : {}),
    ...(isNotification ? {} : { id: g.__worthfulReqId }),
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: `Bearer ${token}`,
  }
  if (sessionId) {
    headers["mcp-session-id"] = sessionId
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    cache: "no-store",
  })

  const nextSession = res.headers.get("mcp-session-id") || sessionId
  if (!res.ok) {
    const errText = await res.text().catch(() => "")
    const err = new Error(
      `MCP HTTP ${res.status}${errText ? `: ${errText.slice(0, 200)}` : ""}`
    ) as Error & { status?: number }
    err.status = res.status
    throw err
  }

  if (isNotification) {
    return { json: null, sessionId: nextSession }
  }

  const text = await res.text()
  return { json: parseMcpBody(text), sessionId: nextSession }
}

async function ensureSession(forceReset = false): Promise<string | null> {
  if (!g.__worthfulSession) {
    g.__worthfulSession = { sessionId: null, initPromise: null }
  }
  if (forceReset) {
    g.__worthfulSession.sessionId = null
    g.__worthfulSession.initPromise = null
  }
  if (g.__worthfulSession.sessionId) {
    return g.__worthfulSession.sessionId
  }
  if (!g.__worthfulSession.initPromise) {
    g.__worthfulSession.initPromise = (async () => {
      const { json, sessionId } = await postJsonRpc(
        "initialize",
        {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "worthful-next", version: "1.0.0" },
        },
        null
      )
      if (json?.error) {
        throw new Error(json.error.message || "MCP initialize failed")
      }
      await postJsonRpc("notifications/initialized", {}, sessionId, true).catch(
        () => null
      )
      g.__worthfulSession!.sessionId = sessionId
      return sessionId
    })().finally(() => {
      if (g.__worthfulSession) g.__worthfulSession.initPromise = null
    })
  }
  return g.__worthfulSession.initPromise
}

export async function callWorthfulTool<T = Record<string, unknown>>(
  toolName: string,
  args?: Record<string, unknown>
): Promise<T> {
  const invoke = async (forceReset: boolean) => {
    const sid = await ensureSession(forceReset)
    const { json } = await postJsonRpc(
      "tools/call",
      {
        name: toolName,
        ...(args ? { arguments: args } : {}),
      },
      sid
    )
    if (!json) throw new Error(`Empty result from ${toolName}`)
    if (json.error) {
      throw new Error(json.error.message || `MCP error in ${toolName}`)
    }
    const res = json.result
    if (!res) throw new Error(`Missing result object from ${toolName}`)

    const text = (res.content || [])
      .filter((c) => typeof c.text === "string")
      .map((c) => c.text!)
      .join("\n")

    if (res.isError) {
      throw new Error(`Worthful MCP error (${toolName}): ${text}`)
    }
    if (res.structuredContent !== undefined) {
      return res.structuredContent as T
    }
    return extractJsonFromText(text) as T
  }

  try {
    return await invoke(false)
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    // Retry once on transient session drop / 404 / 400 session expiration
    if (
      msg.includes("404") ||
      msg.includes("400") ||
      msg.includes("session") ||
      msg.includes("fetch failed") ||
      msg.includes("502") ||
      msg.includes("503")
    ) {
      await new Promise((r) => setTimeout(r, 200))
      return await invoke(true)
    }
    throw err
  }
}

export function getWorthfulEndpoint(): string {
  return (process.env.WORTHFUL_MCP_URL || "https://worthful.app/api/mcp").trim()
}
