import { plan_action_input, uuid } from "@/server/schemas/requests"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { error_response, response_headers } from "@/server/api/response"
import { get_project } from "@/server/services/projects/projects"
import { read_session, verified_session } from "@/server/services/auth/session"
import {
  read_plan,
  change_plan,
} from "@/server/services/projects/milestone_plan"

/**
 * Negotiate milestone terms
 * @tag Projects
 * @openapi
 * @description Send records the author's consent. Approve accepts the selected current versions atomically. Counter replaces one version and sends it in the same request. Propose adds and sends a milestone. Propose and append require the current version IDs in position order.
 * @security SessionCookie
 * @path project_parameters
 * @requestBody plan_action_input required
 * @responseSet write
 * @response 200:id_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/plan">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const input = plan_action_input.parse(await request.json())
    const { client } = await verified_session()
    const id = await change_plan(
      client,
      uuid.parse((await context.params).project_id),
      input
    )
    return Response.json({ data: { id } }, { headers: response_headers })
  } catch (error) {
    return error_response(error, request)
  }
}

/**
 * Read the current milestone plan in delivery order
 * @tag Projects
 * @openapi
 * @security SessionCookie
 * @path project_parameters
 * @responseSet read
 * @response 200:plan_response
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/plan">
) {
  try {
    const id = uuid.parse((await context.params).project_id)
    const { client } = await read_session()
    const project = await get_project(client, id)
    return Response.json(
      { data: await read_plan(client, id, project.plan_versions) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
