import type { NextRequest } from "next/server"
import { agreement_list_query } from "@/server/schemas/parameters"
import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { agreement_input } from "@/server/schemas/requests"
import {
  list_agreements,
  save_draft,
} from "@/server/services/agreements/agreements"
import { project_context } from "@/server/services/projects/project_access"

/**
 * List agreement versions
 * @tag Agreements
 * @openapi
 * @security SessionCookie
 * @path project_parameters
 * @query agreement_list_query
 * @responseSet read
 * @response 200:agreement_list_response
 */
export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/projects/[project_id]/agreements">
) {
  try {
    const { client, project } = await project_context(
      (await context.params).project_id,
      "read"
    )
    const { limit, before } = agreement_list_query.parse(
      Object.fromEntries(request.nextUrl.searchParams)
    )
    return Response.json(
      { data: await list_agreements(client, project.id, limit, before) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}

/**
 * Create an agreement draft
 * @tag Agreements
 * @openapi
 * @security SessionCookie
 * @path project_parameters
 * @requestBody agreement_input required
 * @responseSet write
 * @response 201:id_response
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const { project, user } = await project_context(
      (await context.params).project_id,
      "write"
    )
    const input = agreement_input.parse(await request.json())
    return Response.json(
      { data: { id: await save_draft(project.id, user.id, input) } },
      { headers: response_headers, status: 201 }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
