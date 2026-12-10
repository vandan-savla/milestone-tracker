import { z } from "zod"
import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { agreement_input, page_limit } from "@/server/input"
import { list_agreements, save_draft } from "@/server/models/agreements"
import { project_context } from "@/server/services/project_access"

export async function GET(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements">
) {
  try {
    const { client, project } = await project_context(
      (await context.params).project_id
    )
    const params = new URL(request.url).searchParams
    const before = validate(
      z.coerce.number().int().min(1).max(2147483647).optional(),
      params.get("before") ?? undefined
    )
    const limit = validate(page_limit, params.get("limit") ?? undefined)
    return json_response(
      await list_agreements(client, project.id, limit, before)
    )
  } catch (error) {
    return error_response(error)
  }
}

export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const { project, user } = await project_context(
      (await context.params).project_id
    )
    const input = validate(agreement_input, await request.json())
    return json_response(
      { id: await save_draft(project.id, user.id, input) },
      201
    )
  } catch (error) {
    return error_response(error, request)
  }
}
