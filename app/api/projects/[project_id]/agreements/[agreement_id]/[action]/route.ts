import {
  ApiError,
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { approval_input, uuid } from "@/server/input"
import {
  approve_agreement,
  get_agreement,
  publish_agreement,
  withdraw_agreement,
} from "@/server/models/agreements"
import { signed_pdf_url } from "@/server/services/documents"
import { project_context } from "@/server/services/project_access"

export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]/[action]">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const params = await context.params
    const { client, project, user } = await project_context(params.project_id)
    const agreement = await get_agreement(
      client,
      project.id,
      validate(uuid, params.agreement_id)
    )
    switch (params.action) {
      case "publish":
        return json_response(
          await publish_agreement(project.id, agreement.id, user.id)
        )
      case "approve": {
        const { contentHash } = validate(approval_input, await request.json())
        return json_response(
          await approve_agreement(
            project.id,
            agreement.id,
            user.id,
            contentHash
          )
        )
      }
      case "withdraw":
        return json_response(
          await withdraw_agreement(project.id, agreement.id, user.id)
        )
      default:
        throw new ApiError(404, "not_found", "Agreement action not found")
    }
  } catch (error) {
    return error_response(error, request)
  }
}

export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]/[action]">
) {
  try {
    const params = await context.params
    if (params.action !== "document")
      throw new ApiError(404, "not_found", "Agreement route not found")
    const { client, project } = await project_context(params.project_id)
    const agreement = await get_agreement(
      client,
      project.id,
      validate(uuid, params.agreement_id)
    )
    return json_response(
      await signed_pdf_url(project.id, agreement.id, agreement.pdf_metadata)
    )
  } catch (error) {
    return error_response(error)
  }
}
