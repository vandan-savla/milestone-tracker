import "server-only"
import type { User } from "@supabase/supabase-js"
import type { z } from "zod"
import { createClient as create_client } from "@/lib/server"
import { ApiError } from "@/server/http"
import {
  display_name,
  type sign_in_input,
  type sign_up_input,
} from "@/server/input"
import {
  find_profile,
  provision_profile,
  type UserClient,
} from "@/server/models/profiles"

export function auth_failure(
  error: { status?: number; code?: string; name?: string },
  status = 400
) {
  if (error.status === 429)
    return new ApiError(429, "rate_limited", "Wait and try again")
  if ((error.status ?? 0) >= 500 || error.name === "AuthRetryableFetchError") {
    return new ApiError(
      503,
      "auth_unavailable",
      "Authentication is temporarily unavailable"
    )
  }
  if (error.code === "email_not_confirmed")
    return new ApiError(
      403,
      "email_unverified",
      "Confirm your email before signing in"
    )
  return new ApiError(
    status,
    "auth_failed",
    status === 401 ? "Sign-in failed" : "Authentication could not complete"
  )
}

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

export async function verified_session() {
  const client = await create_client()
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

export async function ensure_profile(client: UserClient, user: User) {
  const existing = await find_profile(client, user.id)
  if (existing) return existing
  const metadata = display_name.safeParse(user.user_metadata.display_name)
  const name = metadata.success
    ? metadata.data
    : user.email?.split("@")[0].trim().slice(0, 120) || "Member"
  await provision_profile(client, user.id, name)
  const profile = await find_profile(client, user.id)
  if (!profile)
    throw new ApiError(
      403,
      "profile_unavailable",
      "An active profile is required"
    )
  return profile
}

export async function sign_up(
  input: z.output<typeof sign_up_input>,
  callbackUrl: string
) {
  const client = await create_client()
  const { data, error } = await client.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { display_name: input.displayName },
      emailRedirectTo: callbackUrl,
    },
  })
  if (error && error.code !== "user_already_exists") throw auth_failure(error)
  if (data.session && data.user?.email_confirmed_at)
    await ensure_profile(client, data.user)
}

export async function sign_in(input: z.output<typeof sign_in_input>) {
  const client = await create_client()
  const { data, error } = await client.auth.signInWithPassword(input)
  if (error) throw auth_failure(error, 401)
  const user = require_confirmed_user(data.user)
  return {
    user: { id: user.id, email: user.email },
    profile: await ensure_profile(client, user),
  }
}

export async function sign_out() {
  const client = await create_client()
  const { error } = await client.auth.signOut({ scope: "local" })
  if (error && error.name !== "AuthSessionMissingError")
    throw auth_failure(error)
}

export async function confirm_email(params: URLSearchParams) {
  const client = await create_client()
  const code = params.get("code")
  const tokenHash = params.get("token_hash")
  const type = params.get("type")
  const result = code
    ? await client.auth.exchangeCodeForSession(code)
    : tokenHash && (type === "email" || type === "signup")
      ? await client.auth.verifyOtp({ token_hash: tokenHash, type })
      : null
  return (
    !!result &&
    !result.error &&
    !!result.data.user?.email_confirmed_at &&
    !result.data.user.is_anonymous
  )
}
