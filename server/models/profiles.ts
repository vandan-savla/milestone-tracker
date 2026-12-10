import "server-only"
import type { z } from "zod"
import type { createClient as create_client } from "@/lib/server"
import type { profile_input } from "@/server/input"
import { ApiError } from "@/server/http"
import { read_data, write_data } from "./database"

const columns = "user_id,display_name,email_reminders,created_at"
export type UserClient = Awaited<ReturnType<typeof create_client>>

export async function find_profile(client: UserClient, userId: string) {
  return read_data(
    await client
      .from("profiles")
      .select(columns)
      .eq("user_id", userId)
      .maybeSingle()
  )
}

export async function provision_profile(
  client: UserClient,
  userId: string,
  name: string
) {
  write_data(
    await client
      .from("profiles")
      .upsert(
        { user_id: userId, display_name: name },
        { onConflict: "user_id", ignoreDuplicates: true }
      )
  )
}

export async function update_profile(
  client: UserClient,
  userId: string,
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
      .eq("user_id", userId)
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
