import { require_same_origin, limit_request_body } from "@/server/api/request"
import { error_response, response_headers } from "@/server/api/response"
import { approval_input, uuid } from "@/server/schemas/requests"
import {
  approve_agreement,
  require_agreement_access,
} from "@/server/services/agreements/agreements"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Approve a published agreement
 * @tag Agreements
 * @openapi
 * @description Both parties approve the same contentHash. The second approval creates the milestones.
 * @security SessionCookie
 * @path agreement_parameters
 * @requestBody approval_input required
 * @responseSet write
 * @response 200:approve_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]/approve">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const { contentHash } = approval_input.parse(await request.json())
    const params = await context.params
    const agreementId = uuid.parse(params.agreement_id)
    const { client, project, user } = await project_context(
      params.project_id,
      "write"
    )
    await require_agreement_access(client, project.id, agreementId)
    return Response.json(
      {
        data: await approve_agreement(
          project.id,
          agreementId,
          user.id,
          contentHash
        ),
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
