import type { NextRequest } from "next/server"
import { project_list_query } from "@/server/schemas/parameters"
import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { create_project_input } from "@/server/schemas/requests"
import {
  create_project,
  list_projects,
} from "@/server/services/projects/projects"
import { ensure_profile } from "@/server/services/profiles/profiles"
import { read_session, verified_session } from "@/server/services/auth/session"

/**
 * List your projects
 * @tag Projects
 * @openapi
 * @security SessionCookie
 * @query project_list_query
 * @responseSet read
 * @response 200:project_list_response
 */
export async function GET(request: NextRequest) {
  try {
    const { client, user } = await read_session()
    const { limit, after } = project_list_query.parse(
      Object.fromEntries(request.nextUrl.searchParams)
    )
    return Response.json(
      { data: await list_projects(client, user.id, limit, after) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}

/**
 * Create a project
 * @tag Projects
 * @openapi
 * @description Title is required. Supply milestones to save an initial draft plan in the same request. Summary, details, currency and timezone have defaults. Choose client or freelancer. Set sendProposal to publish the initial milestone terms immediately.
 * @security SessionCookie
 * @requestBody create_project_input required
 * @responseSet write
 * @response 201:id_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const { client, user } = await verified_session()
    const input = create_project_input.parse(await request.json())
    await ensure_profile(client, user)
    return Response.json(
      { data: { id: await create_project(client, user.id, input) } },
      { headers: response_headers, status: 201 }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
