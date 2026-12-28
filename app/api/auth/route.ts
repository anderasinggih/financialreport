import { NextRequest, NextResponse } from "next/server"
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  isAuthEnabled,
  verifyAccessPassword,
} from "@/lib/server/auth"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  if (!isAuthEnabled()) {
    return NextResponse.json({ ok: true, authEnabled: false })
  }

  let body: { password?: unknown }
  try {
    body = (await req.json()) as { password?: unknown }
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 })
  }

  const password = typeof body.password === "string" ? body.password : ""
  if (!password || !verifyAccessPassword(password)) {
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 })
  }

  const isHttps =
    req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:"

  const res = NextResponse.json({ ok: true })
  res.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: createSessionToken(),
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
  return res
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
  return res
}
