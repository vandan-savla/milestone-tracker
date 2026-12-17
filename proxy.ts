import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

// Persist rotated session cookies before Server Components read the request.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  if (
    !request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"))
  ) {
    if (
      request.nextUrl.pathname === "/" ||
      request.nextUrl.pathname === "/invite"
    )
      return response
    const login = new URL("/", request.url)
    login.searchParams.set(
      "next",
      request.nextUrl.pathname + request.nextUrl.search
    )
    return NextResponse.redirect(login)
  }
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(changes, headers) {
          for (const { name, value } of changes)
            request.cookies.set(name, value)
          response = NextResponse.next({ request })
          for (const { name, value, options } of changes)
            response.cookies.set(name, value, options)
          for (const [name, value] of Object.entries(headers ?? {}))
            response.headers.set(name, value)
        },
      },
    }
  )
  await client.auth.getClaims()
  return response
}
export const config = {
  matcher: [
    "/",
    "/invite",
    "/workspace",
    "/projects/:path*",
    "/notifications",
    "/profile",
  ],
}
