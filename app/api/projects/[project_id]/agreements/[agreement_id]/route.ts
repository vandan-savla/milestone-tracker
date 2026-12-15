import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { agreement_input, uuid } from "@/server/schemas/requests"
import {
  get_agreement,
  require_agreement_access,
  save_draft,
} from "@/server/services/agreements/agreements"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Read an agreement version
 * @tag Agreements
 * @openapi
 * @security SessionCookie
 * @path agreement_parameters
 * @responseSet read
 * @response 200:agreement_response
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]">
) {
  try {
    const params = await context.params
    const { client, project } = await project_context(params.project_id, "read")
    return Response.json(
      {
        data: await get_agreement(
          client,
          project.id,
          uuid.parse(params.agreement_id)
        ),
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}

/**
 * Replace an agreement draft
 * @tag Agreements
 * @openapi
 * @description Only the author can edit a draft.
 * @security SessionCookie
 * @path agreement_parameters
 * @requestBody agreement_input required
 * @responseSet write
 * @response 200:id_response
 */
export async function PUT(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const params = await context.params
    const { client, project, user } = await project_context(
      params.project_id,
      "write"
    )
    const agreementId = uuid.parse(params.agreement_id)
    await require_agreement_access(client, project.id, agreementId)
    const input = agreement_input.parse(await request.json())
    return Response.json(
      {
        data: {
          id: await save_draft(project.id, user.id, input, agreementId),
        },
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
