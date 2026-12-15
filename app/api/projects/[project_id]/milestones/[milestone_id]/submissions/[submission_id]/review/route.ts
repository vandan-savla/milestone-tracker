import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { review_input, uuid } from "@/server/schemas/requests"
import { review_submission } from "@/server/services/milestones/milestones"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Review a milestone submission
 * @tag Milestones
 * @openapi
 * @description Client only. Defect and discretionary reviews require feedback. A partial proposal also requires partialAmountMinor.
 * @security SessionCookie
 * @path submission_parameters
 * @requestBody review_input required
 * @responseSet write
 * @response 200:review_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]/submissions/[submission_id]/review">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const params = await context.params
    const { project, user } = await project_context(params.project_id, "write")
    const input = review_input.parse(await request.json())
    return Response.json(
      {
        data: await review_submission(
          project.id,
          uuid.parse(params.milestone_id),
          uuid.parse(params.submission_id),
          user.id,
          input
        ),
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
