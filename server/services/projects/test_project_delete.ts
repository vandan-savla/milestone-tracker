import "server-only"

import { ApiError } from "@/server/api_error"
import { admin_client, write_data } from "../database/data_api"

export function test_project_delete_enabled() {
  return process.env.ENABLE_TEST_PROJECT_DELETE === "true"
}

export async function delete_test_project(
  project_id: string,
  actor: string,
  updated_at: string
) {
  if (!test_project_delete_enabled())
    throw new ApiError(404, "not_found", "Test project deletion is disabled")

  return write_data<string>(
    await admin_client().rpc("delete_test_project", {
      p_project: project_id,
      p_actor: actor,
      p_updated_at: updated_at,
    })
  )
}
