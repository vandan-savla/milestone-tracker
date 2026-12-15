import { response_headers, error_response } from "@/server/api/response"
import { uuid } from "@/server/schemas/requests"
import { get_milestone } from "@/server/services/milestones/milestones"
import { artifact_download_url } from "@/server/services/milestones/uploads"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Download a submitted file
 * @tag Milestones
 * @openapi
 * @security SessionCookie
 * @path file_parameters
 * @responseSet read
 * @response 200:file_response
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]/uploads/[upload_id]">
) {
  try {
    const params = await context.params
    const { client, project } = await project_context(params.project_id, "read")
    const milestone = await get_milestone(
      client,
      project.id,
      uuid.parse(params.milestone_id)
    )
    return Response.json(
      {
        data: await artifact_download_url(
          project.id,
          milestone.id,
          uuid.parse(params.upload_id),
          milestone.submissions
        ),
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
