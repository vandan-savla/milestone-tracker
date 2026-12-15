import { require_same_origin } from "@/server/api/request"
import { error_response, response_headers } from "@/server/api/response"
import { uuid } from "@/server/schemas/requests"
import {
  require_agreement_access,
  withdraw_agreement,
} from "@/server/services/agreements/agreements"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Withdraw an agreement proposal
 * @tag Agreements
 * @openapi
 * @security SessionCookie
 * @path agreement_parameters
 * @responseSet write
 * @response 200:withdraw_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]/withdraw">
) {
  try {
    require_same_origin(request)
    const params = await context.params
    const agreementId = uuid.parse(params.agreement_id)
    const { client, project, user } = await project_context(
      params.project_id,
      "write"
    )
    await require_agreement_access(client, project.id, agreementId)
    return Response.json(
      { data: await withdraw_agreement(project.id, agreementId, user.id) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
