import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { page_limit, project_input, uuid } from "@/server/input"
import { create_project, list_projects } from "@/server/models/projects"
import {
  ensure_profile,
  verified_session,
} from "@/server/services/authentication"

export async function GET(request: Request) {
  try {
    const { client } = await verified_session()
    const params = new URL(request.url).searchParams
    const limit = validate(page_limit, params.get("limit") ?? undefined)
    const after = validate(uuid.optional(), params.get("after") ?? undefined)
    return json_response(await list_projects(client, limit, after))
  } catch (error) {
    return error_response(error)
  }
}

export async function POST(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const { client, user } = await verified_session()
    const input = validate(project_input, await request.json())
    await ensure_profile(client, user)
    return json_response(
      { id: await create_project(client, user.id, input) },
      201
    )
  } catch (error) {
    return error_response(error, request)
  }
}
