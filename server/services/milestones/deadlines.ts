import "server-only"
import { admin_client, write_data } from "../database/data_api"

export async function due_projects() {
  return write_data<{ project_id: string }[]>(
    await admin_client().rpc("api_due_projects")
  )
}

export async function process_project_deadlines(id: string) {
  return write_data<boolean>(
    await admin_client().rpc("api_process_project_deadlines", { p_project: id })
  )
}
