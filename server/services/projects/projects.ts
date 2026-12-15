import "server-only"
import type { z } from "zod"
import type {
  create_project_input,
  update_project_input,
} from "../../schemas/requests"
import { ApiError } from "@/server/api_error"
import type { UserClient } from "../database/session_client"
import { read_data, write_data } from "../database/data_api"

const columns =
  "id,freelancer_user_id,client_user_id,title,summary,details,currency,timezone,state,planned_start_date,created_at,updated_at,total_amount_minor::text"

export async function list_projects(
  client: UserClient,
  userId: string,
  limit: number,
  after?: string
) {
  let query = client
    .from("projects")
    .select(columns)
    .or(`freelancer_user_id.eq.${userId},client_user_id.eq.${userId}`)
    .order("id")
    .limit(limit + 1)
  if (after) query = query.gt("id", after)
  const rows = read_data(await query) ?? []
  const items = rows.slice(0, limit)
  return { items, nextCursor: rows.length > limit ? items.at(-1)?.id : null }
}

export async function get_project(client: UserClient, id: string) {
  const project = read_data(
    await client.from("projects").select(columns).eq("id", id).maybeSingle()
  )
  if (!project) throw new ApiError(404, "not_found", "Project not found")
  return project
}

export async function get_project_membership(client: UserClient, id: string) {
  const project = read_data(
    await client
      .from("projects")
      .select("id,freelancer_user_id,client_user_id")
      .eq("id", id)
      .maybeSingle()
  )
  if (!project) throw new ApiError(404, "not_found", "Project not found")
  return project
}

export async function create_project(
  client: UserClient,
  actor: string,
  input: z.output<typeof create_project_input>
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
  input: z.output<typeof update_project_input>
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
