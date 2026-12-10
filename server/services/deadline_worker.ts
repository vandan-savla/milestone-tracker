import "server-only"
import {
  due_projects,
  process_project_deadlines,
} from "@/server/models/deadlines"
import { require_worker_token } from "./worker_auth"

export async function process_deadlines(authorization: string | null) {
  require_worker_token(authorization)
  const projects = await due_projects()
  let processed = 0
  let failed = 0
  for (const { project_id } of projects) {
    try {
      if (await process_project_deadlines(project_id)) processed++
    } catch {
      failed++
    }
  }
  return { candidates: projects.length, processed, failed }
}
