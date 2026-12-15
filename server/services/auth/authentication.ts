import "server-only"
import type { z } from "zod"
import type { sign_in_input, sign_up_input } from "../../schemas/requests"
import { create_session_client } from "../database/session_client"
import { ensure_profile } from "../profiles/profiles"
import { auth_failure } from "./auth_error"
import { require_confirmed_user } from "./session"

export async function sign_up(
  input: z.output<typeof sign_up_input>,
  callbackUrl: string
) {
  const client = await create_session_client()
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
  const client = await create_session_client()
  const { data, error } = await client.auth.signInWithPassword(input)
  if (error) throw auth_failure(error, 401)
  const user = require_confirmed_user(data.user)
  return {
    user: { id: user.id, email: user.email },
    profile: await ensure_profile(client, user),
  }
}

export async function sign_out() {
  const client = await create_session_client()
  const { error } = await client.auth.signOut({ scope: "local" })
  if (error && error.name !== "AuthSessionMissingError")
    throw auth_failure(error)
}

export async function confirm_email(params: URLSearchParams) {
  const client = await create_session_client()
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
