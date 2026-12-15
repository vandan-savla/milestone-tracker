import "server-only"
import type { UserClient } from "../database/session_client"
import { ApiError } from "@/server/api_error"
import { read_data } from "../database/data_api"

const columns = "id::text,project_id,event_key,title,created_at,read_at"

export async function list_notifications(
  client: UserClient,
  actor: string,
  limit: number,
  before?: string
) {
  let query = client
    .from("notifications")
    .select(columns)
    .eq("recipient_user_id", actor)
    .order("id", { ascending: false })
    .limit(limit + 1)
  if (before) query = query.lt("id", before)
  const [result, unread] = await Promise.all([
    query,
    client
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_user_id", actor)
      .is("read_at", null),
  ])
  const rows = read_data(result) ?? []
  read_data(unread)
  const items = rows.slice(0, limit)
  return {
    items,
    nextCursor: rows.length > limit ? items.at(-1)?.id : null,
    unreadCount: unread.count ?? 0,
  }
}

export async function read_notification(
  client: UserClient,
  actor: string,
  id: string
) {
  const updated = read_data(
    await client
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("recipient_user_id", actor)
      .is("read_at", null)
      .select(columns)
      .maybeSingle()
  )
  if (updated) return updated
  const existing = read_data(
    await client
      .from("notifications")
      .select(columns)
      .eq("id", id)
      .eq("recipient_user_id", actor)
      .maybeSingle()
  )
  if (!existing) throw new ApiError(404, "not_found", "Notification not found")
  return existing
}

export async function read_all_notifications(
  client: UserClient,
  actor: string
) {
  const result = await client
    .from("notifications")
    .update({ read_at: new Date().toISOString() }, { count: "exact" })
    .eq("recipient_user_id", actor)
    .is("read_at", null)
  read_data(result)
  return { updated: result.count ?? 0 }
}
