import "server-only"

import type { z } from "zod"
import { project_lifecycle_input } from "@/server/schemas/requests"
import { write_data } from "../database/data_api"
import type { UserClient } from "../database/session_client"

export async function change_project_lifecycle(
  client: UserClient,
  project_id: string,
  input: z.output<typeof project_lifecycle_input>
) {
  return write_data<"closed" | "completed">(
    await client.rpc("change_project_lifecycle", {
      p_project: project_id,
      p_action: input.action,
      p_updated_at: input.updatedAt,
    })
  )
}
