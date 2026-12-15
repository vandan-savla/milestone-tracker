import { require_same_origin } from "@/server/api/request"
import { error_response, response_headers } from "@/server/api/response"
import { uuid } from "@/server/schemas/requests"
import {
  publish_agreement,
  require_agreement_access,
} from "@/server/services/agreements/agreements"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Publish an agreement draft
 * @tag Agreements
 * @openapi
 * @description The author receives the contentHash required for approval.
 * @security SessionCookie
 * @path agreement_parameters
 * @responseSet write
 * @response 200:publish_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]/publish">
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
      { data: await publish_agreement(project.id, agreementId, user.id) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
