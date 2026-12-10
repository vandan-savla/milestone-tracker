import {
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { project_details } from "@/server/input"
import { update_project } from "@/server/models/projects"
import { project_context } from "@/server/services/project_access"

export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]">
) {
  try {
    const { project } = await project_context((await context.params).project_id)
    return json_response(project)
  } catch (error) {
    return error_response(error)
  }
}

export async function PUT(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(request)
    const { project, client } = await project_context(
      (await context.params).project_id
    )
    const input = validate(project_details, await request.json())
    await update_project(client, project.id, input)
    return json_response({ id: project.id })
  } catch (error) {
    return error_response(error, request)
  }
}
