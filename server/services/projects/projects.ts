import "server-only"
import type { z } from "zod"
import type {
  create_project_input,
  update_project_input,
} from "../../schemas/requests"
import { ApiError } from "@/server/api_error"
import type { UserClient } from "../database/session_client"
import { read_data, write_data } from "../database/data_api"
import { read_project_names } from "./project_participants"

const columns =
  "id,freelancer_user_id,client_user_id,created_by,title,summary,details,currency,timezone,state,planned_start_date,plan_versions,created_at,updated_at,total_amount_minor::text"

const open_seats = { client: null, freelancer: null }

export async function list_projects(
  client: UserClient,
  userId: string,
  limit: number,
  after?: string,
  options: { query?: string; state?: string; recent?: boolean } = {}
) {
  let query = client
    .from("projects")
    .select(columns)
    .or(`freelancer_user_id.eq.${userId},client_user_id.eq.${userId}`)
    .limit(limit + 1)
  if (options.state) query = query.eq("state", options.state)
  if (options.query)
    query = query.ilike(
      "title",
      "%" + options.query.replace(/[\\%_]/g, "\\$&") + "%"
    )
  if (options.recent) query = query.order("updated_at", { ascending: false })
  query = query.order("id")
  if (after) query = query.gt("id", after)
  const rows = read_data(await query) ?? []
  const items = rows.slice(0, limit)
  const names = await read_project_names(
    client,
    items.map(({ id }) => id)
  )
  return {
    items: items.map((project) => ({
      ...project,
      participants: names.get(project.id) ?? open_seats,
    })),
    nextCursor: rows.length > limit ? items.at(-1)?.id : null,
  }
}

export async function get_project(client: UserClient, id: string) {
  const [result, names] = await Promise.all([
    client.from("projects").select(columns).eq("id", id).maybeSingle(),
    read_project_names(client, [id]),
  ])
  const project = read_data(result)
  if (!project) throw new ApiError(404, "not_found", "Project not found")
  return { ...project, participants: names.get(id) ?? open_seats }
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
  const { milestones, role, sendProposal, ...fields } = input
  if (milestones)
    return write_data<string>(
      await client.rpc("create_milestone_project", {
        p_project: { ...fields, role, sendProposal },
        p_milestones: milestones,
      })
    )
  const project = write_data<{ id: string } | null>(
    await client
      .from("projects")
      .insert({
        [role === "client" ? "client_user_id" : "freelancer_user_id"]: actor,
        ...fields,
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
      "Only the project creator can edit its brief"
    )
}
