import {
  ApiError,
  json_response,
  validate,
  error_response,
  require_same_origin,
  limit_request_body,
} from "@/server/http"
import { uuid } from "@/server/input"
import { get_milestone } from "@/server/models/milestones"
import {
  require_freelancer,
  upload_artifact,
  upload_max_bytes,
} from "@/server/services/milestone_uploads"
import { project_context } from "@/server/services/project_access"

export async function POST(
  request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]/uploads">
) {
  try {
    require_same_origin(request)
    request = limit_request_body(
      request,
      upload_max_bytes + 32_768,
      "multipart/form-data"
    )
    const params = await context.params
    const { client, project, user } = await project_context(params.project_id)
    require_freelancer(project.freelancer_user_id, user.id)
    const milestone = await get_milestone(
      client,
      project.id,
      validate(uuid, params.milestone_id)
    )
    if (
      !["not_started", "in_progress", "revision_requested"].includes(
        milestone.state
      )
    )
      throw new ApiError(
        409,
        "conflict",
        "This milestone is not accepting uploads"
      )

    let form: FormData
    try {
      form = await request.formData()
    } catch (error) {
      if (error instanceof TypeError)
        throw new ApiError(
          400,
          "invalid_multipart",
          "Send a multipart form with one file"
        )
      throw error
    }
    const file = form.get("file")
    if (!(file instanceof File) || form.getAll("file").length !== 1)
      throw new ApiError(
        400,
        "file_required",
        "Send one file in the file field"
      )
    return json_response(
      await upload_artifact(project.id, milestone.id, file),
      201
    )
  } catch (error) {
    return error_response(error)
  }
}
