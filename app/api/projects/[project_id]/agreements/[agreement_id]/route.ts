import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { agreement_input, uuid } from "@/server/input"
import { get_agreement, save_draft } from "@/server/models/agreements"
import { project_context } from "@/server/services/project_access"

export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]">
) {
  try {
    const params = await context.params
    const { client, project } = await project_context(params.project_id)
    return json_response(
      await get_agreement(
        client,
        project.id,
        validate(uuid, params.agreement_id)
      )
    )
  } catch (error) {
    return error_response(error)
  }
}

export async function PUT(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]">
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
    const input = validate(agreement_input, await request.json())
    return json_response({
      id: await save_draft(project.id, user.id, input, agreement.id),
    })
  } catch (error) {
    return error_response(error, request)
  }
}
