import { json_response, error_response } from "@/server/http"
import { list_milestones } from "@/server/models/milestones"
import { project_context } from "@/server/services/project_access"

export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones">
) {
  try {
    const { client, project } = await project_context(
      (await context.params).project_id
    )
    return json_response(await list_milestones(client, project.id))
  } catch (error) {
    return error_response(error)
  }
}
