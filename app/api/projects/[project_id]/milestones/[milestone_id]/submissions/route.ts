import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { submission_input, uuid } from "@/server/input"
import { submit_milestone } from "@/server/models/milestones"
import {
  require_freelancer,
  resolve_artifacts,
} from "@/server/services/milestone_uploads"
import { project_context } from "@/server/services/project_access"

export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]/submissions">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const params = await context.params
    const { project, user } = await project_context(params.project_id)
    require_freelancer(project.freelancer_user_id, user.id)
    const milestoneId = validate(uuid, params.milestone_id)
    const input = validate(submission_input, await request.json())
    const id = await submit_milestone(
      project.id,
      milestoneId,
      user.id,
      input.note,
      await resolve_artifacts(project.id, milestoneId, input.artifacts)
    )
    return json_response({ id }, 201)
  } catch (error) {
    return error_response(error, request)
  }
}
