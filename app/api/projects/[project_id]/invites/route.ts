import { response_headers, error_response } from "@/server/api/response"
import {
  require_same_origin,
  limit_request_body,
  app_origin,
} from "@/server/api/request"
import { invitation_input } from "@/server/schemas/requests"
import { issue_invite } from "@/server/services/projects/invitations"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Create a shareable invitation
 * @tag Invitations
 * @openapi
 * @description Project creator only. Copy the returned URL to invite the other participant. The link expires in seven days.
 * @security SessionCookie
 * @path project_parameters
 * @requestBody invitation_input required
 * @responseSet write
 * @response 201:invite_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/invites">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const { project, user } = await project_context(
      (await context.params).project_id,
      "write"
    )
    const { email } = invitation_input.parse(await request.json())
    return Response.json(
      {
        data: await issue_invite(
          project.id,
          user.id,
          email,
          app_origin(request)
        ),
      },
      { headers: response_headers, status: 201 }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
