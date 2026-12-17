import "server-only"
import type { UserClient } from "../database/session_client"
import { read_data } from "../database/data_api"

export async function project_counts(client: UserClient, userId: string) {
  return Promise.all(
    (["active", "draft", "completed", "closed"] as const).map(async (state) => {
      const result = await client
        .from("projects")
        .select("id", { head: true, count: "exact" })
        .or(`freelancer_user_id.eq.${userId},client_user_id.eq.${userId}`)
        .eq("state", state)
      read_data(result)
      return { state, count: result.count ?? 0 }
    })
  )
}
