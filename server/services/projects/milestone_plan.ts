import "server-only"
import type { UserClient } from "../database/session_client"
import { write_data, read_data } from "../database/data_api"
import type { z } from "zod"
import type { PlanOffer } from "@/lib/workspace/types"
import type { plan_action_input } from "@/server/schemas/requests"

export async function change_plan(
  client: UserClient,
  project: string,
  input: z.output<typeof plan_action_input>
) {
  return write_data<string>(
    await client.rpc("change_milestone_plan", {
      p_project: project,
      p_action: input.action,
      p_versions: input.versions,
      p_terms: "terms" in input ? input.terms : null,
    })
  )
}

export async function read_plan(
  client: UserClient,
  project: string,
  versions: string[]
): Promise<PlanOffer[]> {
  if (!versions.length) return []
  return (
    read_data(
      await client
        .from("agreements")
        .select(
          "id,plan_position,version,state,authored_by,terms,earliest_start_date,expires_at,review_days"
        )
        .eq("project_id", project)
        .in("id", versions)
        .order("plan_position")
    ) ?? []
  )
}
