import { json_response, validate, error_response } from "@/server/http"
import { uuid } from "@/server/input"
import { get_milestone } from "@/server/models/milestones"
import { artifact_download_url } from "@/server/services/milestone_uploads"
import { project_context } from "@/server/services/project_access"

export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/milestones/[milestone_id]/uploads/[upload_id]">
) {
  try {
    const params = await context.params
    const { client, project } = await project_context(params.project_id)
    const milestone = await get_milestone(
      client,
      project.id,
      validate(uuid, params.milestone_id)
    )
    return json_response(
      await artifact_download_url(
        project.id,
        milestone.id,
        validate(uuid, params.upload_id),
        milestone.submissions
      )
    )
  } catch (error) {
    return error_response(error)
  }
}
