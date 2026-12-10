"use server"

import { redirect } from "next/navigation"
import { ApiError, validate } from "@/server/http"
import { redemption_input, sign_in_input } from "@/server/input"
import {
  ensure_profile,
  sign_in,
  verified_session,
} from "@/server/services/authentication"
import { redeem_invite } from "@/server/services/invitations"

export async function accept_invitation(token: string, form: FormData) {
  const invite = validate(redemption_input, { token })
  const signedOut = form.has("email")
  let projectId: string
  try {
    if (signedOut) {
      const credentials = validate(sign_in_input, {
        email: form.get("email"),
        password: form.get("password"),
      })
      const { user } = await sign_in(credentials)
      projectId = await redeem_invite(user.id, invite.token)
    } else {
      const { client, user } = await verified_session()
      await ensure_profile(client, user)
      projectId = await redeem_invite(user.id, invite.token)
    }
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    const retry = new URLSearchParams({ token, error: String(error.status) })
    if (signedOut) retry.set("switch", "1")
    redirect(`/invite?${retry}`)
  }
  redirect(`/api/projects/${projectId}`)
}
