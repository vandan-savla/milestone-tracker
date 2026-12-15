import { response_headers, error_response } from "@/server/api/response"
import { list_milestones } from "@/server/services/milestones/milestones"
import { project_context } from "@/server/services/projects/project_access"

/**
 * List project milestones
 * @tag Milestones
 * @openapi
 * @security SessionCookie
 * @path project_parameters
 * @responseSet read
 * @response 200:milestone_list_response
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones">
) {
  try {
    const { client, project } = await project_context(
      (await context.params).project_id,
      "read"
    )
    return Response.json(
      { data: await list_milestones(client, project.id) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
