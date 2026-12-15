import { ApiError } from "@/server/api_error"
import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { uuid } from "@/server/schemas/requests"
import { get_milestone } from "@/server/services/milestones/milestones"
import {
  require_freelancer,
  require_uploadable_state,
  upload_artifact,
  upload_max_bytes,
} from "@/server/services/milestones/uploads"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Upload a milestone file
 * @tag Milestones
 * @openapi
 * @description Freelancer only. Use the returned upload_id when submitting work.
 * @security SessionCookie
 * @path milestone_parameters
 * @requestBody upload_body required
 * @requestContentType multipart/form-data
 * @responseSet write
 * @response 201:upload_response
 */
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
    const { client, project, user } = await project_context(
      params.project_id,
      "write"
    )
    require_freelancer(project.freelancer_user_id, user.id)
    const milestone = await get_milestone(
      client,
      project.id,
      uuid.parse(params.milestone_id)
    )
    require_uploadable_state(milestone.state)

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
    return Response.json(
      { data: await upload_artifact(project.id, milestone.id, file) },
      { headers: response_headers, status: 201 }
    )
  } catch (error) {
    return error_response(error)
  }
}
