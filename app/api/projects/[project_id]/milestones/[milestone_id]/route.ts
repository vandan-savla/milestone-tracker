import { response_headers, error_response } from "@/server/api/response"
import { uuid } from "@/server/schemas/requests"
import { get_milestone } from "@/server/services/milestones/milestones"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Read a milestone and its submissions
 * @tag Milestones
 * @openapi
 * @security SessionCookie
 * @path milestone_parameters
 * @responseSet read
 * @response 200:milestone_response
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]">
) {
  try {
    const params = await context.params
    const { client, project } = await project_context(params.project_id, "read")
    return Response.json(
      {
        data: await get_milestone(
          client,
          project.id,
          uuid.parse(params.milestone_id)
        ),
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
