import "server-only"
import { createClient } from "@supabase/supabase-js"
import { ApiError } from "@/server/api_error"

export function admin_client() {
  const env = process.env
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  const secret = env.SUPABASE_SECRET_KEY
  if (!url || !secret) {
    throw new ApiError(
      503,
      "database_not_configured",
      "Supabase server access is not configured"
    )
  }
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

type DataResult<T> = { data: T; error: { code: string } | null }

export function write_data<T>(
  result: { data: T; error: null } | { data: null; error: { code: string } }
): T {
  if (result.error === null) return result.data
  const { code } = result.error
  if (code === "42501")
    throw new ApiError(403, "forbidden", "This action is not available to you")
  if (code === "P0002")
    throw new ApiError(404, "not_found", "The requested record was not found")
  if (["23505", "40001", "55000"].includes(code)) {
    throw new ApiError(
      409,
      "conflict",
      "The current state does not allow this action"
    )
  }
  if (code.startsWith("22") || code.startsWith("23")) {
    throw new ApiError(
      422,
      "invalid_workflow",
      "The request does not satisfy the workflow requirements"
    )
  }
  console.error("Data API command failed", { code })
  throw new ApiError(
    503,
    "database_unavailable",
    "The application database is temporarily unavailable"
  )
}

export function read_data<T>(result: DataResult<T>): T {
  if (result.error) {
    console.error("RLS-backed read failed", { code: result.error.code })
    throw new ApiError(
      503,
      "read_unavailable",
      "The record could not be loaded"
    )
  }
  return result.data
}
