import "server-only"
import type { z } from "zod"
import type { project_details, project_input } from "@/server/input"
import { ApiError } from "@/server/http"
import type { UserClient } from "./profiles"
import { admin_client, read_data, write_data } from "./database"

const columns =
  "id,freelancer_user_id,client_user_id,title,summary,details,currency,timezone,state,planned_start_date,created_at,updated_at"

export async function list_projects(
  client: UserClient,
  limit: number,
  after?: string
) {
  let query = client
    .from("projects")
    .select(columns)
    .order("id")
    .limit(limit + 1)
  if (after) query = query.gt("id", after)
  const rows = read_data(await query) ?? []
  const items = rows.slice(0, limit)
  return { items, nextCursor: rows.length > limit ? items.at(-1)?.id : null }
}

export async function find_project(client: UserClient, id: string) {
  return read_data(
    await client.from("projects").select(columns).eq("id", id).maybeSingle()
  )
}

export async function create_project(
  client: UserClient,
  actor: string,
  input: z.output<typeof project_input>
) {
  const project = write_data<{ id: string } | null>(
    await client
      .from("projects")
      .insert({
        freelancer_user_id: actor,
        ...input,
      })
      .select("id")
      .single()
  )
  if (!project)
    throw new ApiError(
      503,
      "project_unavailable",
      "The project could not be created"
    )
  return project.id
}

export async function update_project(
  client: UserClient,
  id: string,
  input: z.output<typeof project_details>
) {
  const updated = write_data(
    await client
      .from("projects")
      .update(input)
      .eq("id", id)
      .select("id")
      .maybeSingle()
  )
  if (!updated)
    throw new ApiError(
      403,
      "forbidden",
      "Only the freelancer can edit project details"
    )
}

export async function store_invitation(
  project: string,
  actor: string,
  email: string
) {
  const invitation = write_data<{ id: string; expires_at: string } | null>(
    await admin_client()
      .rpc("api_issue_project_invite", {
        p_project: project,
        p_actor: actor,
        p_email: email,
      })
      .single()
  )
  if (!invitation)
    throw new ApiError(
      503,
      "invite_unavailable",
      "The invitation could not be created"
    )
  return invitation
}

export async function redeem_invitation(actor: string, digest: Buffer) {
  return write_data<string>(
    await admin_client().rpc("api_redeem_project_invite", {
      p_digest: digest.toString("hex"),
      p_actor: actor,
    })
  )
}
