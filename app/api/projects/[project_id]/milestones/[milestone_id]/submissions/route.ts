import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { submission_input, uuid } from "@/server/schemas/requests"
import { submit_milestone } from "@/server/services/milestones/milestones"
import { require_freelancer } from "@/server/services/milestones/uploads"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Submit milestone work
 * @tag Milestones
 * @openapi
 * @description Freelancer only. Each artifact contains either external_url or upload_id.
 * @security SessionCookie
 * @path milestone_parameters
 * @requestBody submission_input required
 * @responseSet write
 * @response 201:id_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]/submissions">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const params = await context.params
    const { project, user } = await project_context(params.project_id, "write")
    require_freelancer(project.freelancer_user_id, user.id)
    const milestoneId = uuid.parse(params.milestone_id)
    const input = submission_input.parse(await request.json())
    const id = await submit_milestone(project.id, milestoneId, user.id, input)
    return Response.json(
      { data: { id } },
      { headers: response_headers, status: 201 }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
