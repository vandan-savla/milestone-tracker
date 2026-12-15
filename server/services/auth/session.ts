import "server-only"
import type { User } from "@supabase/supabase-js"
import { ApiError } from "@/server/api_error"
import { create_session_client } from "../database/session_client"
import { auth_failure } from "./auth_error"

export function require_confirmed_user(user: User | null) {
  if (!user || user.is_anonymous)
    throw new ApiError(401, "sign_in_required", "Sign in to continue")
  if (!user.email || !user.email_confirmed_at)
    throw new ApiError(
      403,
      "email_unverified",
      "Confirm your email to continue"
    )
  return user
}

export async function read_session() {
  const client = await create_session_client()
  const { data, error } = await client.auth.getClaims()
  if (
    error &&
    (error.status === 429 ||
      (error.status ?? 0) >= 500 ||
      error.name === "AuthRetryableFetchError")
  )
    throw auth_failure(error)

  const claims = data?.claims
  if (
    !claims?.sub ||
    claims.role !== "authenticated" ||
    claims.is_anonymous === true
  )
    throw new ApiError(401, "sign_in_required", "Sign in to continue")
  if (typeof claims.email !== "string" || !claims.email)
    throw new ApiError(
      403,
      "email_unverified",
      "Confirm your email to continue"
    )

  return { client, user: { id: claims.sub, email: claims.email } }
}

export async function verified_session() {
  const client = await create_session_client()
  const { data, error } = await client.auth.getUser()
  if (
    error &&
    (error.status === 429 ||
      (error.status ?? 0) >= 500 ||
      error.name === "AuthRetryableFetchError")
  ) {
    throw auth_failure(error)
  }
  return { client, user: require_confirmed_user(error ? null : data.user) }
}
