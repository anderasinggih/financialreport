import { NextRequest, NextResponse } from "next/server"
import { AUTH_COOKIE_NAME, isAuthEnabled, verifySessionToken } from "@/lib/server/auth"

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/"
  return raw
}

export function proxy(req: NextRequest) {
  if (!isAuthEnabled()) {
    return NextResponse.next()
  }

  const { pathname, search } = req.nextUrl

  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next()
  }

  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value
  const authenticated = verifySessionToken(token)

  if (pathname === "/login") {
    if (authenticated) {
      const target = sanitizeNextPath(req.nextUrl.searchParams.get("next"))
      return NextResponse.redirect(new URL(target, req.url))
    }
    return NextResponse.next()
  }

  if (authenticated) {
    return NextResponse.next()
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const loginUrl = new URL("/login", req.url)
  const target = `${pathname}${search}`
  if (target && target !== "/") {
    loginUrl.searchParams.set("next", target)
  }
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
