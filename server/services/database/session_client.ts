import "server-only"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { ApiError } from "@/server/api_error"

/**
 * If using Fluid compute: Don't put this client in a global variable. Always create a new client within each
 * function when using it.
 */
export async function create_session_client() {
  const cookieStore = await cookies()
  const env = process.env
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) {
    throw new ApiError(
      503,
      "auth_not_configured",
      "Supabase Auth is not configured"
    )
  }

  return createServerClient(url, publishableKey, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
  })
}

export type UserClient = Awaited<ReturnType<typeof create_session_client>>
