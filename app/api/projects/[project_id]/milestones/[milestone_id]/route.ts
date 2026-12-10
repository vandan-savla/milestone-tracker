import { json_response, validate, error_response } from "@/server/http"
import { uuid } from "@/server/input"
import { get_milestone } from "@/server/models/milestones"
import { project_context } from "@/server/services/project_access"

export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]">
) {
  try {
    const params = await context.params
    const { client, project } = await project_context(params.project_id)
    return json_response(
      await get_milestone(
        client,
        project.id,
        validate(uuid, params.milestone_id)
      )
    )
  } catch (error) {
    return error_response(error)
  }
}
