import "server-only"

import type { Project } from "@/lib/workspace/types"
import { read_data } from "../database/data_api"
import type { UserClient } from "../database/session_client"

type ProjectNames = {
  project_id: string
  client_name: string | null
  freelancer_name: string | null
}

export async function read_project_names(
  client: UserClient,
  project_ids: string[]
) {
  if (project_ids.length === 0)
    return new Map<string, Project["participants"]>()
  const rows =
    read_data<ProjectNames[] | null>(
      await client.rpc("project_display_names", { p_project_ids: project_ids })
    ) ?? []

  return new Map(
    rows.map(({ project_id, client_name, freelancer_name }) => [
      project_id,
      { client: client_name, freelancer: freelancer_name },
    ])
  )
}
