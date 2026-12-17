"use server"

import { redirect } from "next/navigation"
import { ZodError } from "zod"
import { ApiError } from "@/server/api_error"
import { redemption_input, sign_in_input } from "@/server/schemas/requests"
import { ensure_profile } from "@/server/services/profiles/profiles"
import { sign_in } from "@/server/services/auth/authentication"
import { verified_session } from "@/server/services/auth/session"
import { redeem_invite } from "@/server/services/projects/invitations"

export async function accept_invitation(token: string, form: FormData) {
  const signedOut = form.has("email")
  let projectId: string
  try {
    const invite = redemption_input.parse({ token })
    if (signedOut) {
      const credentials = sign_in_input.parse({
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
    if (!(error instanceof ApiError || error instanceof ZodError)) throw error
    const status = error instanceof ApiError ? error.status : 400
    const retry = new URLSearchParams({ token, error: String(status) })
    if (signedOut) retry.set("switch", "1")
    redirect(`/invite?${retry}`)
  }
  redirect(`/projects/${projectId}#offers`)
}
