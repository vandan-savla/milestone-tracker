import { require_same_origin, limit_request_body } from "@/server/api/request"
import { error_response, response_headers } from "@/server/api/response"
import { project_lifecycle_input, uuid } from "@/server/schemas/requests"
import { verified_session } from "@/server/services/auth/session"
import { change_project_lifecycle } from "@/server/services/projects/project_lifecycle"

/**
 * Close or reopen a project
 * @tag Projects
 * @openapi
 * @description Either participant can close a completed project. Only its freelancer can reopen it. Pass the updated_at timestamp from the project response as updatedAt.
 * @security SessionCookie
 * @path project_parameters
 * @requestBody project_lifecycle_input required
 * @responseSet write
 * @response 200:project_lifecycle_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/lifecycle">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const input = project_lifecycle_input.parse(await request.json())
    const project_id = uuid.parse((await context.params).project_id)
    const { client } = await verified_session()
    const state = await change_project_lifecycle(client, project_id, input)
    return Response.json({ data: { state } }, { headers: response_headers })
  } catch (error) {
    return error_response(error, request)
  }
}
