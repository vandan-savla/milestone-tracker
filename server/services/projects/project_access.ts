import "server-only"

import { uuid } from "../../schemas/requests"
import { get_project_membership } from "./projects"
import { read_session, verified_session } from "@/server/services/auth/session"

export async function project_context(
  projectId: string,
  access: "read" | "write"
) {
  const id = uuid.parse(projectId)
  const session = await (access === "read"
    ? read_session()
    : verified_session())
  const project = await get_project_membership(session.client, id)
  return { ...session, project }
}
