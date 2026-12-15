import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { update_project_input, uuid } from "@/server/schemas/requests"
import {
  get_project,
  update_project,
} from "@/server/services/projects/projects"
import { read_session } from "@/server/services/auth/session"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Read a project
 * @tag Projects
 * @openapi
 * @description Includes the sum of saved milestones as total_amount_minor in the project's currency.
 * @security SessionCookie
 * @path project_parameters
 * @responseSet read
 * @response 200:project_response
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]">
) {
  try {
    const { client } = await read_session()
    const projectId = uuid.parse((await context.params).project_id)
    return Response.json(
      { data: await get_project(client, projectId) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}

/**
 * Replace project details
 * @tag Projects
 * @openapi
 * @description Freelancer only. Supply title, summary and details.
 * @security SessionCookie
 * @path project_parameters
 * @requestBody update_project_input required
 * @responseSet write
 * @response 200:id_response
 */
export async function PUT(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const { project, client } = await project_context(
      (await context.params).project_id,
      "write"
    )
    const input = update_project_input.parse(await request.json())
    await update_project(client, project.id, input)
    return Response.json(
      { data: { id: project.id } },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
