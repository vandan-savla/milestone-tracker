import "server-only"
import { createHash } from "node:crypto"
import { ApiError } from "@/server/api_error"
import { admin_client, write_data } from "../database/data_api"

export async function issue_invite(
  projectId: string,
  actor: string,
  email: string,
  origin: string
) {
  const invite = write_data<{ id: string; expires_at: string } | null>(
    await admin_client()
      .rpc("api_issue_project_invite", {
        p_project: projectId,
        p_actor: actor,
        p_email: email,
      })
      .single()
  )
  if (!invite)
    throw new ApiError(
      503,
      "invite_unavailable",
      "The invitation could not be created"
    )
  const link = new URL("/invite", origin)
  link.searchParams.set("token", invite.id)
  return {
    id: invite.id,
    expiresAt: invite.expires_at,
    token: invite.id,
    url: link.href,
  }
}

export async function redeem_invite(actor: string, token: string) {
  return write_data<string>(
    await admin_client().rpc("api_redeem_project_invite", {
      p_digest: createHash("sha256").update(token).digest("hex"),
      p_actor: actor,
    })
  )
}
