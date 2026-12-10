import "server-only"
import { createHash } from "node:crypto"
import { redeem_invitation, store_invitation } from "@/server/models/projects"

export async function issue_invite(
  projectId: string,
  actor: string,
  email: string,
  origin: string
) {
  const invite = await store_invitation(projectId, actor, email)
  const link = new URL("/invite", origin)
  link.searchParams.set("token", invite.id)
  return {
    id: invite.id,
    expiresAt: invite.expires_at,
    token: invite.id,
    url: link.href,
  }
}

export function redeem_invite(actor: string, token: string) {
  return redeem_invitation(actor, createHash("sha256").update(token).digest())
}
