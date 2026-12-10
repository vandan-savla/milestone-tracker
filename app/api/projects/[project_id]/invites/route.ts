import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
  app_origin,
} from "@/server/http"
import { invitation_input } from "@/server/input"
import { issue_invite } from "@/server/services/invitations"
import { project_context } from "@/server/services/project_access"

export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/invites">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const { project, user } = await project_context(
      (await context.params).project_id
    )
    const { email } = validate(invitation_input, await request.json())
    return json_response(
      await issue_invite(project.id, user.id, email, app_origin(request)),
      201
    )
  } catch (error) {
    return error_response(error, request)
  }
}
