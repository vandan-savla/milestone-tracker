import "server-only"
import type { User } from "@supabase/supabase-js"
import type { z } from "zod"
import type { UserClient } from "../database/session_client"
import { display_name, type profile_input } from "../../schemas/requests"
import { ApiError } from "@/server/api_error"
import { read_data, write_data } from "../database/data_api"

const columns = "user_id,display_name,email_reminders,created_at"

async function _find_profile(client: UserClient, user_id: string) {
  return read_data(
    await client
      .from("profiles")
      .select(columns)
      .eq("user_id", user_id)
      .maybeSingle()
  )
}

async function _provision_profile(
  client: UserClient,
  user_id: string,
  name: string
) {
  write_data(
    await client
      .from("profiles")
      .upsert(
        { user_id: user_id, display_name: name },
        { onConflict: "user_id", ignoreDuplicates: true }
      )
  )
}

export async function update_profile(
  client: UserClient,
  user_id: string,
  input: z.output<typeof profile_input>
) {
  const fields = {
    display_name: input.displayName,
    email_reminders: input.emailReminders,
  }
  const updated = read_data(
    await client
      .from("profiles")
      .update(fields)
      .eq("user_id", user_id)
      .select(columns)
      .maybeSingle()
  )
  if (!updated)
    throw new ApiError(
      403,
      "profile_unavailable",
      "An active profile is required"
    )
  return updated
}

export async function ensure_profile(client: UserClient, user: User) {
  const existing = await _find_profile(client, user.id)
  if (existing) return existing
  const metadata = display_name.safeParse(user.user_metadata.display_name)
  const name = metadata.success
    ? metadata.data
    : user.email?.split("@")[0].trim().slice(0, 120) || "Member"
  await _provision_profile(client, user.id, name)
  const profile = await _find_profile(client, user.id)
  if (!profile)
    throw new ApiError(
      403,
      "profile_unavailable",
      "An active profile is required"
    )
  return profile
}
