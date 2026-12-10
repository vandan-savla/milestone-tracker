import "server-only"
import { ApiError, validate } from "@/server/http"
import { uuid } from "@/server/input"
import { find_project } from "@/server/models/projects"
import { verified_session } from "./authentication"

export async function project_context(projectId: string) {
  const session = await verified_session()
  const id = validate(uuid, projectId)
  const project = await find_project(session.client, id)
  if (!project) throw new ApiError(404, "not_found", "Project not found")
  return { ...session, project }
}
