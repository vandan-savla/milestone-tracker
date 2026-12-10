import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { review_input, uuid } from "@/server/input"
import { review_submission } from "@/server/models/milestones"
import { project_context } from "@/server/services/project_access"

export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]/submissions/[submission_id]/review">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const params = await context.params
    const { project, user } = await project_context(params.project_id)
    const input = validate(review_input, await request.json())
    return json_response(
      await review_submission(
        project.id,
        validate(uuid, params.milestone_id),
        validate(uuid, params.submission_id),
        user.id,
        input
      )
    )
  } catch (error) {
    return error_response(error, request)
  }
}
